/**
 * Read bounded backup receipts from operator-controlled, read-only mounts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Config, Effect, FileSystem, Schema } from "effect"
import { join } from "node:path"

const receipt = Schema.fromJsonString(Schema.Struct({
  at: Schema.Int.check(Schema.isGreaterThan(0)),
  ok: Schema.Boolean,
  snapshot: Schema.String.check(Schema.isPattern(/^(?:[a-f0-9]{64})?$/))
}))

const inventory = Schema.fromJsonString(Schema.Struct({
  at: Schema.Int,
  bytes: Schema.Int,
  remote: Schema.Literals([0, 1]),
  databases: Schema.Array(Schema.Struct({
    name: Schema.String.check(Schema.isPattern(/^[a-z0-9_-]{1,64}$/)),
    bytes: Schema.Int,
    connections: Schema.Int
  }))
}))

const readInventory = Effect.fnUntraced(function*(path: string) {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(path))) return
  const info = yield* fs.lstat(path)
  if (info.type !== "File" || info.size > 65536) return
  return yield* Schema.decodeUnknownEffect(inventory)(yield* fs.readFileString(path))
})

const read = Effect.fnUntraced(function*(path: string, now: number, maximumAge: number) {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(path))) return { at: -1, status: -1 }

  const info = yield* fs.lstat(path)
  if (info.type !== "File" || info.size > 1024) return { at: -1, status: 0 }

  const report = yield* Schema.decodeUnknownEffect(receipt)(yield* fs.readFileString(path))
  if (report.at > now || (report.ok && !report.snapshot)) return { at: -1, status: 0 }

  const status = !report.ok ? 0 : now - report.at >= maximumAge ? 2 : 1
  return { ...report, status }
})

/**
 * Distinguish absent (-1), failing (0), fresh (1) and stale (2) observations.
 * Only timestamps and verdicts cross the owner API boundary.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const externalReports = Effect.gen(function*() {
  const repositories = yield* Config.schema(
    Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,31}(,[a-z][a-z0-9-]{0,31}){0,31}$/)),
    "BACKUP_REPORTS"
  ).pipe(Config.withDefault(""))

  const values: Record<string, number> = {}
  if (!repositories) return values

  const root = yield* Config.NonEmptyString("BACKUP_REPORT_DIR").pipe(Config.withDefault("/run/backup-reports"))
  const now = yield* Clock.currentTimeMillis

  for (const name of new Set(repositories.split(","))) {
    const prefix = "external_" + name + "_"
    const details = yield* readInventory(join(root, name, "inventory.json")).pipe(Effect.result)
    if (details._tag === "Success" && details.success && details.success.at <= now) {
      const { at, bytes, remote, databases } = details.success
      values[prefix + "inventory_ms"] = at
      values[prefix + "repository_bytes"] = bytes
      values[prefix + "remote"] = remote
      for (const db of databases) {
        values[prefix + "database_" + db.name + "_bytes"] = db.bytes
        values[prefix + "database_" + db.name + "_connections"] = db.connections
      }
    }
    let current: string | undefined
    for (const kind of ["snapshot", "check", "restore"]) {
      const limit = kind === "restore" ? 8 * 86400000 : 26 * 3600000
      const result = yield* read(join(root, name, kind + ".json"), now, limit).pipe(Effect.result)
      const report = result._tag === "Success" ? result.success : { at: -1, status: 0 }
      const snapshot = "snapshot" in report && typeof report.snapshot === "string" ? report.snapshot : undefined

      if (kind === "snapshot") current = snapshot
      if (kind === "restore") values[prefix + "restore_latest"] = Number(!!current && current === snapshot)

      values[prefix + kind + "_ms"] = report.at
      values[prefix + kind + "_status"] = kind === "check" && report.status === 1 && current !== snapshot
        ? 2
        : report.status
    }
  }

  return values
})
