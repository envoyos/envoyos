/**
 * Beta migration squash: regenerates each journal as one baseline and proves it builds the same schema as the
 * committed history.
 * @stability unstable
 * @since 0.0.1
 */
import { developmentPassword } from "@envoyos/crypto/Random"
import { executeMigrations } from "@envoyos/database/migrations/Command"
import { Config, ConfigProvider, Console, Effect, FileSystem, Option, Path, Schema, Stream } from "effect"
import { Command, Flag } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { pid } from "node:process"

/**
 * A squash step failed, or the regenerated baseline builds a different schema.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class BaselineFailed
  extends Schema.TaggedError<BaselineFailed>("@envoyos/scripts/database/BaselineFailed")("BaselineFailed", {
    message: Schema.String
  })
{}

// Fixture migrations reference Core tables, so both journals squash and apply together.
const journals = [
  { name: "core", config: "drizzle.config.ts", folder: "apps/server/drizzle" },
  { name: "fixtures", config: "drizzle.fixtures.config.ts", folder: "apps/server/drizzle-fixtures" }
] as const

const handwritten = (name: string) => "apps/server/drizzle-handwritten/" + name + ".sql"

const run = Effect.fnUntraced(function*(
  args: readonly [string, ...Array<string>],
  options: { readonly env?: Record<string, string> } = {}
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make(args[0], args.slice(1), {
    ...options,
    extendEnv: true,
    stdin: "ignore"
  }))

  const [stdout, stderr, exitCode] = yield* Effect.all([
    child.stdout.pipe(Stream.decodeText(), Stream.mkString),
    child.stderr.pipe(Stream.decodeText(), Stream.mkString),
    child.exitCode
  ], { concurrency: "unbounded" })
  if (exitCode !== 0) {
    return yield* new BaselineFailed({ message: args.join(" ") + " failed:\n" + stderr.slice(-4096) })
  }

  return stdout
}, Effect.scoped)

// Starting clusters must only reach the developer's own Docker daemon.
const requireLocalDocker = Effect.gen(function*() {
  const context = (yield* run(["docker", "context", "show"])).trim()
  const endpoint = yield* run(["docker", "context", "inspect", context, "--format", "{{.Endpoints.docker.Host}}"])
  const remote = yield* Config.option(Config.String("DOCKER_HOST"))
  if (!endpoint.startsWith("unix://") || Option.isSome(remote)) {
    return yield* new BaselineFailed({ message: "Use a local Docker socket and unset DOCKER_HOST" })
  }
})

// Regenerates a journal from its Drizzle schema, then appends what Drizzle cannot express.
const regenerate = Effect.fnUntraced(function*(journal: typeof journals[number]) {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path

  yield* fs.remove(journal.folder, { recursive: true, force: true })
  yield* fs.makeDirectory(journal.folder)
  yield* run(["pnpm", "exec", "drizzle-kit", "generate", "--config", journal.config, "--name", "baseline"], {
    env: { NODE_OPTIONS: "--conditions=workspace-source" }
  })

  const [folder] = yield* fs.readDirectory(journal.folder)
  const migration = join(journal.folder, folder, "migration.sql")
  const generated = yield* fs.readFileString(migration)
  const tail = yield* fs.readFileString(handwritten(journal.name))
  yield* fs.writeFileString(migration, generated.trimEnd() + "\n--> statement-breakpoint\n" + tail)
})

// Migrates a fresh cluster with the repository's runner, then dumps its schema, privileges and seed rows.
const dumpSchema = Effect.fnUntraced(function*(project: string, folders: { core: string; fixtures: string }) {
  const env = {
    PG_PORT: "0",
    HTTPS_PORT: "0",
    S3_PORT: "0",
    VALKEY_PORT: "0",
    PG_PASSWORD: developmentPassword(),
    RUNTIME_PASSWORD: developmentPassword(),
    MIGRATOR_PASSWORD: developmentPassword(),
    ENGINE_PASSWORD: developmentPassword(),
    S3_SECRET: developmentPassword(),
    VALKEY_PASSWORD: developmentPassword()
  }
  const compose = (...args: Array<string>) =>
    run([
      "docker",
      "compose",
      "-p",
      project,
      "--env-file",
      "/dev/null",
      "-f",
      "infrastructure/compose.dev.yaml",
      "-f",
      "apps/server/test/setup/compose.test.yaml",
      ...args
    ], { env })

  yield* Effect.addFinalizer(() => compose("down", "-v", "-t", "0").pipe(Effect.orDie))
  yield* compose("up", "-d", "--wait", "postgres")
  yield* compose("run", "--rm", "-T", "--no-deps", "provision")

  const address = (yield* compose("port", "postgres", "5432")).trim()
  const settings = ConfigProvider.fromUnknown({
    DATABASE_MIGRATION_URL: "postgresql://migrator:" + env.MIGRATOR_PASSWORD + "@" + address + "/workspace",
    MIGRATIONS_DIRECTORY: folders.core,
    FIXTURE_MIGRATIONS_DIRECTORY: folders.fixtures
  })
  yield* executeMigrations("migrate", { fixtures: true }).pipe(Effect.provide(ConfigProvider.layer(settings)))

  // Seeds are rows, so the dump keeps data. The journals hold the migration names and hashes, which always differ.
  return yield* compose(
    "exec",
    "-T",
    "postgres",
    "pg_dump",
    "-U",
    "workspace",
    "-d",
    "workspace",
    "--exclude-table-data=metadata.*"
  )
}, Effect.scoped)

const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g

// Sorts the column definitions of a CREATE TABLE and the column list of a COPY.
const sortColumns = (block: string) =>
  block
    .replace(
      /(CREATE TABLE [^\n]+ \(\n)([\s\S]*?)(\n\);)/,
      (_, head: string, body: string, end: string) =>
        head + body.split("\n").map((line) => line.replace(/,$/, "")).sort().join("\n") + end
    )
    .replace(
      /^(COPY \S+ \()([^)]*)(\) FROM stdin;)$/m,
      (_, head: string, list: string, end: string) => head + list.split(", ").sort().join(", ") + end
    )

// Sorts a dump into one block per object. pg_dump orders objects by dependencies first, so two equal schemas built in
// different orders can list them differently. The session restrict key changes on every dump, and seeded rows may hold
// random UUIDs. With `columns`, column order is ignored too: a squash moves each column a later `ALTER TABLE` added to
// its place in the Drizzle table.
const normalizeDump = (dump: string, columns: boolean) =>
  dump
    .split(/\n(?=--\n-- (?:Name|Data for Name): )/)
    .slice(1)
    .map((block) => {
      const kept = block.split("\n").filter((line) => !/^\\(un)?restrict /.test(line)).join("\n").trimEnd()
      const masked = kept.includes("; Type: TABLE DATA;") ? kept.replace(uuid, "<uuid>") : kept

      return columns ? sortColumns(masked) : masked
    })
    .sort()
    .join("\n\n") + "\n"

const compare = Effect.fnUntraced(function*(from: string, output: string) {
  const fs = yield* FileSystem.FileSystem
  const { join, resolve } = yield* Path.Path

  // The committed history is the reference, so it comes from git and not from the folder just regenerated.
  const previous = yield* fs.makeTempDirectoryScoped()
  const archive = join(previous, "history.tar")
  yield* run(["git", "archive", "-o", archive, from, "--", ...journals.map(({ folder }) => folder)])
  yield* run(["tar", "-xf", archive, "-C", previous])

  const project = "envoyos-baseline-" + pid
  const [before, after] = yield* Effect.all([
    dumpSchema(project + "-previous", {
      core: join(previous, journals[0].folder),
      fixtures: join(previous, journals[1].folder)
    }),
    dumpSchema(project + "-candidate", { core: resolve(journals[0].folder), fixtures: resolve(journals[1].folder) })
  ], { concurrency: 2 })

  yield* fs.makeDirectory(output, { recursive: true })
  const files = {
    before: join(output, "previous.sql"),
    after: join(output, "candidate.sql"),
    diff: join(output, "schema.diff")
  }
  yield* fs.writeFileString(files.before, normalizeDump(before, false))
  yield* fs.writeFileString(files.after, normalizeDump(after, false))

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const diff = yield* spawner.string(ChildProcess.make("diff", ["-u", files.before, files.after]))
  yield* fs.writeFileString(files.diff, diff)
  if (normalizeDump(before, true) !== normalizeDump(after, true)) {
    return yield* new BaselineFailed({ message: "The baseline builds a different schema. See " + files.diff })
  }

  // Code names its columns, so their order inside a table is not part of the schema it relies on.
  yield* Console.log(
    "The baseline builds the same schema as " + from + (diff ? ", up to column order. See " + files.diff : ".")
  )
}, Effect.scoped)

/**
 * `baseline [--from <ref>] [--output <dir>]`: squashes the Core and fixture journals and compares the schemas.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const baseline = Command.make("baseline", {
  from: Flag.String("from").pipe(
    Flag.withDescription("Git revision whose migration history the new baseline must match"),
    Flag.withDefault("HEAD")
  ),
  output: Flag.String("output").pipe(
    Flag.withDescription("Directory for the two normalized schema dumps and their diff"),
    Flag.withDefault(".envoyos/baseline")
  )
}, ({ from, output }) =>
  Effect.gen(function*() {
    yield* requireLocalDocker
    yield* Effect.forEach(journals, regenerate, { discard: true })
    yield* compare(from, output)
  })).pipe(
    Command.withDescription(
      "Replace every migration with one baseline generated from the Drizzle schema plus the hand-written SQL in " +
        "apps/server/drizzle-handwritten, then fail unless it builds the same schema, privileges included, as the " +
        "history at --from. Needs Docker."
    )
  )
