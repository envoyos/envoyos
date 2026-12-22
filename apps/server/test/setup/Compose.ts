/**
 * Docker Compose commands and the cluster shape that the database test setup uses.
 */
import { Effect, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

/**
 * The Compose project of one database test worker. Values stay plain strings because Vitest serializes them from
 * the global setup to each worker.
 */
export interface Cluster {
  readonly project: string
  readonly address: string
  readonly container: string
  readonly env: Readonly<Record<string, string>>
  readonly reports: ReadonlyArray<{ readonly applied: ReadonlyArray<string>; readonly pending: ReadonlyArray<string> }>
}

declare module "vitest" {
  interface ProvidedContext {
    readonly databaseClusters: ReadonlyArray<Cluster>
  }
}

export class DatabaseSetupError extends Schema.TaggedError<DatabaseSetupError>()("DatabaseSetupError", {
  step: Schema.String,
  exitCode: Schema.Number,
  stderr: Schema.String
}) {}

const stderrLimit = 4096

/** Runs a command and returns its trimmed stdout. A nonzero exit fails with the tail of stderr. */
export const command = Effect.fnUntraced(function*(
  step: string,
  name: string,
  args: ReadonlyArray<string>,
  options: { readonly env?: Readonly<Record<string, string>>; readonly input?: string } = {}
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make(name, args, {
    env: options.env,
    extendEnv: true,
    stdin: options.input === undefined ? "ignore" : Stream.make(new TextEncoder().encode(options.input))
  }))

  const [stdout, stderr, exitCode] = yield* Effect.all([
    child.stdout.pipe(Stream.decodeText(), Stream.mkString),
    child.stderr.pipe(Stream.decodeText(), Stream.mkString),
    child.exitCode
  ], { concurrency: "unbounded" })
  if (exitCode !== 0) return yield* new DatabaseSetupError({ step, exitCode, stderr: stderr.slice(-stderrLimit) })

  return stdout.trim()
}, Effect.scoped)

/**
 * Runs `docker compose` for one test project: the development Compose file with the test-only PostgreSQL override.
 */
export const compose = (
  cluster: Pick<Cluster, "project" | "env">,
  step: string,
  args: ReadonlyArray<string>,
  input?: string
) =>
  command(step, "docker", [
    "compose",
    "-p",
    cluster.project,
    "--env-file",
    "/dev/null",
    "-f",
    "infrastructure/compose.dev.yaml",
    "-f",
    "apps/server/test/setup/compose.test.yaml",
    ...args
  ], { env: cluster.env, ...(input === undefined ? {} : { input }) })

/** Runs a psql script as the cluster superuser on the `postgres` maintenance database. */
export const superuser = (cluster: Pick<Cluster, "project" | "env">, step: string, script: string) =>
  compose(cluster, step, [
    "exec",
    "-T",
    "postgres",
    "psql",
    "-XwqAt",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "workspace",
    "-d",
    "postgres"
  ], script)

/** Returns a published loopback address, or fails when Compose bound the service elsewhere. */
export const loopback = Effect.fnUntraced(function*(
  cluster: Pick<Cluster, "project" | "env">,
  service: string,
  port: string
) {
  const address = yield* compose(cluster, "port " + service, ["port", service, port])
  if (!/^127\.0\.0\.1:\d+$/.test(address)) {
    return yield* new DatabaseSetupError({
      step: "port " + service,
      exitCode: 0,
      stderr: "Not a loopback address: " + address
    })
  }

  return address
})
