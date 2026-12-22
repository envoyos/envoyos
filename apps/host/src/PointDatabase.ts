/**
 * Closed PostgreSQL copies owned by a single installation. The application never gets
 * CONNECT on a point. Switch names and record the operation in one transaction.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Point, restoreBytes } from "@envoyos/protocol/AppPoints"
import { Effect, Schema } from "effect"

import { databaseName } from "./AppDatabase.ts"
import { docker, psql } from "./Docker.ts"
import { CapacityExceeded, HostStateInvalid, HostUsage, RecoveryRefused } from "./HostError.ts"

// A point copies a whole application database with CREATE DATABASE … TEMPLATE, so it gets the archive deadline.
const sql = (postgres: string, statement: string) =>
  psql(postgres, "postgres", statement + "\n", { user: "postgres", timeout: "2 hours" })

const copy = (id: string, point: string) => databaseName(id) + "_p" + sha256Hex(point).slice(0, 24)

/**
 * The recovery point databases stored in the cluster.
 * @internal
 */
export const storedPoints = Effect.fnUntraced(function*(postgres: string) {
  const records = yield* sql(
    postgres,
    `SELECT datname, shobj_description(oid,'pg_database') FROM pg_database
WHERE datname ~ '^app_[0-9a-f]{32}_p[0-9a-f]{24}$' AND NOT datallowconn AND datdba='postgres'::regrole
  AND shobj_description(oid,'pg_database') ~ '^[0-9A-Fa-f-]{36}:[0-9a-f]{64}$';`
  )
  const stored = []
  for (const record of records.split("\n")) {
    const [name, seal] = record.split("|")
    const [point, digest] = seal?.split(":") ?? []

    if (name && Schema.is(Point.fields.point)(point)) stored.push({ name, point, digest })
  }

  return stored
})

/**
 * Whether a point database belongs to the app.
 * @internal
 */
export function ownsPoint(id: string, row: { name: string; point: string }) {
  return copy(id, row.point) === row.name
}

const selected = Effect.fnUntraced(function*(postgres: string, id: string, point: string) {
  const row = (yield* storedPoints(postgres)).find((item) => item.point === point && ownsPoint(id, item))
  if (!row) {
    return yield* new RecoveryRefused({
      message: "Recovery point is not owned by this application.",
      reason: "Mismatch"
    })
  }

  return row
})

const size = Effect.fnUntraced(function*(postgres: string, source: string) {
  const bytes = Number(yield* sql(postgres, "SELECT pg_database_size('" + source + "');"))
  if (!Number.isSafeInteger(bytes) || bytes <= 0) {
    return yield* new HostStateInvalid({ message: "Cannot measure the application database." })
  }

  return bytes
})

const reserve = Effect.fnUntraced(function*(postgres: string, required: number) {
  const free = Number(yield* docker(["exec", postgres, "sh", "-ec", "df -Pk \"$PGDATA\" | awk 'END {print $4}'"])) *
    1024

  if (!Number.isSafeInteger(required) || !Number.isSafeInteger(free) || free < required) {
    return yield* new CapacityExceeded({
      message: "Not enough disk space to copy the application database safely.",
      required,
      available: Number.isSafeInteger(free) ? free : undefined
    })
  }

  return required
})

/**
 * Check the safety copy and reserve room to restore either database, including WAL headroom.
 * @internal
 */
export const previewSpace = Effect.fnUntraced(function*(postgres: string, id: string, point: string) {
  const row = yield* selected(postgres, id, point)
  const current = yield* size(postgres, databaseName(id))
  const backup = yield* size(postgres, row.name)

  return yield* reserve(postgres, restoreBytes(current, backup))
})

// Only an unsealed copy in this installation's staging namespace can be abandoned.
// CREATE DATABASE runs outside a transaction, so death before the first COMMENT is possible.
// A verifier can outlive the agent. Disconnect it only on this private staging copy.
const prepare = Effect.fnUntraced(function*(postgres: string, source: string, target: string, runtime: string) {
  yield* sql(
    postgres,
    `SELECT 'DROP DATABASE ${target} WITH (FORCE)' FROM pg_database
WHERE datname='${target}' AND datdba='postgres'::regrole AND
  (shobj_description(oid,'pg_database')='envoyos verifying ${target}' OR
   (NOT datallowconn AND datacl IS NULL AND shobj_description(oid,'pg_database') IS NULL))
\\gexec`
  )

  const bytes = yield* size(postgres, source)
  yield* reserve(postgres, 2 * bytes + 67108864)
  yield* sql(postgres, `CREATE DATABASE ${target} TEMPLATE ${source} ALLOW_CONNECTIONS false;`)

  const digest = yield* Effect.gen(function*() {
    yield* sql(
      postgres,
      `BEGIN;
COMMENT ON DATABASE ${target} IS 'envoyos verifying ${target}';
REVOKE ALL ON DATABASE ${target} FROM PUBLIC;
GRANT CONNECT ON DATABASE ${target} TO ${runtime}_m;
ALTER DATABASE ${target} ALLOW_CONNECTIONS true;
COMMIT;`
    )

    // Hash the logical dump inside PostgreSQL's container. Fix the random psql delimiter
    // for comparison only. The host never receives or executes the dumped SQL.
    const checksum = yield* docker([
      "exec",
      postgres,
      "flock",
      "-w",
      "60",
      "/var/run/postgresql/envoyos-app-copy.lock",
      "bash",
      "-eo",
      "pipefail",
      "-c",
      "pg_dump -w -U \"$1\" -d \"$2\" --restrict-key=EnvoyOSPoint | sha256sum",
      "seal",
      runtime + "_m",
      target
    ], { timeout: "2 hours" })
    yield* sql(postgres, `ALTER DATABASE ${target} ALLOW_CONNECTIONS false;`)

    if (!/^[a-f0-9]{64}  -$/.test(checksum)) {
      return yield* new HostStateInvalid({ message: "Failed to verify the application copy." })
    }

    return checksum.slice(0, 64)
  }).pipe(Effect.tapError(() => sql(postgres, `DROP DATABASE ${target};`)))

  return { bytes, digest }
})

/**
 * Copy an app database into a recovery point database.
 * @internal
 */
export const snapshot = Effect.fnUntraced(function*(postgres: string, id: string, point: string) {
  const key = yield* Schema.decodeUnknownEffect(Point.fields.point)(point).pipe(
    Effect.mapError(() => new HostUsage({ message: "Invalid recovery point identifier." }))
  )
  const runtime = databaseName(id)
  const target = copy(id, key)

  if ((yield* storedPoints(postgres)).some((row) => row.name === target && row.point === key)) {
    return yield* size(postgres, target)
  }

  const { bytes, digest } = yield* prepare(postgres, runtime, target, runtime)
  yield* sql(postgres, `COMMENT ON DATABASE ${target} IS '${key}:${digest}';`)

  return bytes
})

/**
 * Drop a recovery point database.
 * @internal
 */
export const discard = Effect.fnUntraced(function*(postgres: string, id: string, point: string) {
  const row = yield* selected(postgres, id, point)
  yield* sql(postgres, `DROP DATABASE ${row.name};`)
})

/**
 * Replace an app database with a recovery point. The operation and point make a replay distinct from a later restore
 * of the same point.
 * @internal
 */
export const replace = Effect.fnUntraced(function*(postgres: string, id: string, point: string, operation = point) {
  const row = yield* selected(postgres, id, point)
  const runtime = databaseName(id)
  const marker = sha256Hex(JSON.stringify([id, operation, point]))
  const candidate = runtime + "_t" + marker.slice(0, 24)
  const previous = runtime + "_o" + marker.slice(0, 24)
  const applied = yield* sql(
    postgres,
    `SELECT 1 FROM pg_database WHERE datname='${runtime}'
    AND datdba='postgres'::regrole AND shobj_description(oid,'pg_database')='envoyos restored ${marker}';`
  )

  if (!applied) {
    const { digest } = yield* prepare(postgres, row.name, candidate, runtime)
    if (digest !== row.digest) {
      yield* sql(postgres, `DROP DATABASE ${candidate};`)
      return yield* new RecoveryRefused({ message: "Application copy failed its content check.", reason: "Mismatch" })
    }

    // A lost COMMIT response must not rewind migrations or writes on the next attempt.
    yield* sql(
      postgres,
      `BEGIN;
ALTER DATABASE ${runtime} ALLOW_CONNECTIONS false;
ALTER DATABASE ${runtime} RENAME TO ${previous};
COMMENT ON DATABASE ${previous} IS 'envoyos previous ${marker}';
ALTER DATABASE ${candidate} RENAME TO ${runtime};
COMMENT ON DATABASE ${runtime} IS 'envoyos restored ${marker}';
GRANT CONNECT ON DATABASE ${runtime} TO ${runtime}, ${runtime}_m;
ALTER ROLE ${runtime} IN DATABASE ${runtime} SET search_path = public;
ALTER DATABASE ${runtime} ALLOW_CONNECTIONS true;
COMMIT;`
    ).pipe(Effect.tapError(() => sql(postgres, `DROP DATABASE IF EXISTS ${candidate};`)))
  }

  yield* sql(
    postgres,
    `SELECT 'DROP DATABASE ${previous}' FROM pg_database
WHERE datname='${previous}' AND NOT datallowconn AND datdba='postgres'::regrole
  AND shobj_description(oid,'pg_database')='envoyos previous ${marker}'
\\gexec`
  )
})
