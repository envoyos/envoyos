/**
 * PostgreSQL upgrade rehearsal for interrupted backfills and mixed schema versions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Schedule, Stream } from "effect"
import { Command } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { backfill, contract, expand, fresh, readers, requireDocument, seed } from "./ItemMigration.ts"

const docker = Effect.fnUntraced(function*(args: ReadonlyArray<string>) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const process = yield* spawner.spawn(ChildProcess.make("docker", args, { stderr: "inherit" }))

  const output = yield* process.stdout.pipe(Stream.decodeText(), Stream.mkString)
  const code = yield* process.exitCode
  if (code !== 0) return yield* Effect.fail("docker " + args[0] + " exited with code " + code)

  return output.trim()
}, Effect.scoped)

// The portable file requires release images and volumes, so `docker compose config` cannot resolve it here.
const postgresImage = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const compose = yield* fs.readFileString("infrastructure/portable/compose.yaml")
  const image = /^ {2}postgres:\n {4}image: (?:&\S+ )?(\S+)$/m.exec(compose)?.[1]

  if (!image) return yield* Effect.fail("infrastructure/portable/compose.yaml names no postgres image")

  return image
})

const run = Effect.fn("Database.rehearseUpgrade")(function*() {
  const image = yield* postgresImage
  const id = yield* Effect.acquireRelease(
    docker(["run", "--detach", "--network", "none", "--env", "POSTGRES_HOST_AUTH_METHOD=trust", image]),
    (id) => docker(["rm", "--force", "--volumes", id]).pipe(Effect.orDie)
  )

  // The image starts a temporary socket-only server before the durable instance.
  const ready = docker(["exec", id, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]).pipe(
    Effect.retry({ times: 80, schedule: Schedule.spaced("250 millis") })
  )

  const sql = (query: string, database = "postgres") =>
    docker(["exec", id, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database, "-c", query])

  const verify = Effect.fnUntraced(function*(step: string, query: string, expected: string) {
    const actual = yield* sql(query)
    if (actual !== expected) return yield* Effect.fail(step + " expected " + expected + ", got " + actual)
    yield* Console.log(step, actual || "none")
  })

  yield* ready
  yield* sql(seed)
  yield* sql(expand)
  yield* verify("Expanded readers", readers, "7|7|7")
  yield* verify("First cursor", backfill, "9")

  // Disconnect before committing the next batch. Both the data and the cursor must roll back.
  yield* verify("Uncommitted cursor", "BEGIN; " + backfill, "18")
  yield* docker(["restart", id])
  yield* ready
  yield* verify(
    "Restored cursor and converted rows",
    "SELECT cursor_id, (SELECT count(document) FROM demo.items) FROM demo.progress",
    "9|3"
  )

  yield* sql(`INSERT INTO demo.items VALUES (5, 'item 5', '{"text":"item 5"}')`)
  yield* verify("Mixed readers", readers, "8|8|8")
  yield* verify("Resumed cursor", backfill, "18")
  yield* verify("Last cursor", backfill, "21")
  yield* verify("Pending batches", backfill, "")

  yield* sql(requireDocument)
  yield* verify("Compatible readers", readers, "8|8|8")
  yield* sql(contract)
  yield* verify(
    "Final rows",
    "SELECT string_agg(id || '=' || (document ->> 'text'), ',' ORDER BY id) FROM demo.items",
    "3=item 3,5=item 5,6=item 6,9=item 9,12=item 12,15=item 15,18=item 18,21=item 21"
  )

  yield* sql("CREATE DATABASE clean")
  yield* sql(fresh, "clean")

  const dump = (database: string) =>
    docker(["exec", id, "pg_dump", "-U", "postgres", "--schema-only", "--schema=demo", database]).pipe(
      Effect.map((output) => output.replace(/^\\(?:un)?restrict .*$/gm, ""))
    )

  const installed = yield* dump("clean")
  const upgraded = yield* dump("postgres")
  if (installed !== upgraded) return yield* Effect.fail("Clean and upgraded schemas differ")

  yield* Console.log("Clean and upgraded schema dumps match.")
}, Effect.scoped)

/**
 * Restarts a disposable PostgreSQL container during a backfill and compares the upgraded schema with a clean install.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const rehearsal = Command.make("rehearse-upgrade", {}, () => run()).pipe(
  Command.withDescription("Verify a resumable schema change in a disposable PostgreSQL container")
)
