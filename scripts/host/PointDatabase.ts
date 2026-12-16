/**
 * Closed PostgreSQL copies owned by a single installation. The application never gets
 * CONNECT on a point. Switch names in one transaction after checking the copy.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Point } from "@envoyos/protocol/AppPoints"
import { Effect, Schema } from "effect"

import { databaseName, docker } from "./AppOperator.ts"

const sql = (postgres: string, statement: string) =>
  docker(
    ["exec", "-i", postgres, "psql", "-XwqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
    statement + "\n"
  )

const copy = (id: string, point: string) => databaseName(id) + "_p" + sha256Hex(point).slice(0, 24)

/** @internal */
export const storedPoints = Effect.fnUntraced(function*(postgres: string) {
  const records = yield* sql(
    postgres,
    `SELECT datname, shobj_description(oid,'pg_database') FROM pg_database
WHERE datname ~ '^app_[0-9a-f]{32}_p[0-9a-f]{24}$' AND NOT datallowconn AND datdba='postgres'::regrole;`
  )
  const stored = []
  for (const record of records.split("\n")) {
    const [name, point] = record.split("|")
    if (name && Schema.is(Point.fields.point)(point)) stored.push({ name, point })
  }
  return stored
})

/** @internal */
export function ownsPoint(id: string, row: { name: string; point: string }) {
  return copy(id, row.point) === row.name
}

const reserve = Effect.fnUntraced(function*(postgres: string, source: string) {
  const bytes = Number(yield* sql(postgres, "SELECT pg_database_size('" + source + "');"))
  const free = Number(yield* docker(["exec", postgres, "sh", "-ec", "df -Pk \"$PGDATA\" | awk 'END {print $4}'"])) *
    1024
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || !Number.isSafeInteger(free) || free < bytes * 2 + 67108864) {
    return yield* Effect.fail("Not enough disk space to copy the application database safely.")
  }
  return bytes
})

const verify = Effect.fnUntraced(function*(postgres: string, db: string, runtime: string) {
  yield* sql(
    postgres,
    `BEGIN;
REVOKE ALL ON DATABASE ${db} FROM PUBLIC;
GRANT CONNECT ON DATABASE ${db} TO ${runtime}_m;
ALTER DATABASE ${db} ALLOW_CONNECTIONS true;
COMMIT;`
  )
  // Read every table under the owning migration role, without writing another copy to disk.
  yield* docker([
    "exec",
    postgres,
    "pg_dump",
    "-w",
    "-U",
    runtime + "_m",
    "-d",
    db,
    "--no-sync",
    "--format=custom",
    "--file=/dev/null"
  ])
  yield* sql(postgres, `ALTER DATABASE ${db} ALLOW_CONNECTIONS false;`)
})

/** @internal */
export const snapshot = Effect.fnUntraced(function*(postgres: string, id: string, point: string) {
  const key = yield* Schema.decodeUnknownEffect(Point.fields.point)(point)
  const runtime = databaseName(id)
  const db = copy(id, key)
  const size = yield* reserve(postgres, runtime)

  yield* sql(postgres, `CREATE DATABASE ${db} TEMPLATE ${runtime} ALLOW_CONNECTIONS false;`)
  yield* Effect.gen(function*() {
    yield* verify(postgres, db, runtime)
    yield* sql(postgres, `COMMENT ON DATABASE ${db} IS '${key}';`)
  }).pipe(Effect.tapError(() => sql(postgres, `DROP DATABASE ${db};`)))

  return size
})

/** @internal */
export const discard = Effect.fnUntraced(function*(postgres: string, id: string, point: string) {
  const db = copy(id, point)
  if (!(yield* storedPoints(postgres)).some((row) => row.name === db && row.point === point)) {
    return yield* Effect.fail("Recovery point is not owned by this application.")
  }
  yield* sql(postgres, `DROP DATABASE ${db};`)
})

/** @internal */
export const replace = Effect.fnUntraced(function*(postgres: string, id: string, point: string) {
  const db = copy(id, point)
  if (!(yield* storedPoints(postgres)).some((row) => row.name === db && row.point === point)) {
    return yield* Effect.fail("Recovery point is not owned by this application.")
  }

  const runtime = databaseName(id)
  const candidate = runtime + "_t" + sha256Hex(point).slice(0, 24)
  const previous = runtime + "_o" + sha256Hex(point).slice(0, 24)
  yield* reserve(postgres, db)
  yield* sql(postgres, `CREATE DATABASE ${candidate} TEMPLATE ${db} ALLOW_CONNECTIONS false;`)
  yield* Effect.gen(function*() {
    yield* verify(postgres, candidate, runtime)
    // ALTER DATABASE RENAME refuses connected clients. Never terminate unrelated sessions.
    yield* sql(
      postgres,
      `BEGIN;
ALTER DATABASE ${runtime} ALLOW_CONNECTIONS false;
ALTER DATABASE ${runtime} RENAME TO ${previous};
ALTER DATABASE ${candidate} RENAME TO ${runtime};
GRANT CONNECT ON DATABASE ${runtime} TO ${runtime}, ${runtime}_m;
ALTER ROLE ${runtime} IN DATABASE ${runtime} SET search_path = public;
ALTER DATABASE ${runtime} ALLOW_CONNECTIONS true;
COMMIT;`
    )
  }).pipe(Effect.tapError(() => sql(postgres, `DROP DATABASE IF EXISTS ${candidate};`)))

  yield* sql(postgres, `DROP DATABASE ${previous};`)
})
