/**
 * Read bounded backup receipts from operator-controlled, read-only mounts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Clock, DateTime, Effect, FileSystem, Schema } from "effect"
import { join } from "node:path"

import { RecoveryConfig } from "./RecoveryConfig.ts"

// The gauge reports the index, so new reasons go at the end.
const reasons = ["none", "space", "kit", "objects", "database", "permissions", "repository", "budget"] as const
const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

// The host's backup jobs write these files, so they are a contract between two releases. A receipt of another
// format fails to decode and reads as failing until both sides agree again.
const format = Schema.Literal(1)

const resultSchema = Schema.Struct({
  format,
  at: Schema.Int.check(Schema.isGreaterThan(0)),
  ok: Schema.Boolean,
  reason: Schema.optionalKey(Schema.Literals(reasons)),
  duration: Schema.optionalKey(count),
  oldest: Schema.optionalKey(count),
  last: Schema.optionalKey(count),
  snapshot: Schema.String.check(Schema.isPattern(/^(?:[a-f0-9]{64})?$/))
})
const receipt = Schema.fromJsonString(resultSchema)

const inventory = Schema.fromJsonString(Schema.Struct({
  format,
  at: Schema.Int,
  bytes: count,
  boundary: Schema.optionalKey(count),
  generation: Schema.optionalKey(Uuid),
  snapshot: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))),
  points: Schema.optionalKey(count),
  expected: Schema.optionalKey(count),
  copied: Schema.optionalKey(count),
  objectBytes: Schema.optionalKey(count),
  complete: Schema.optionalKey(Schema.Boolean),
  listed: Schema.optionalKey(Schema.Boolean),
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

// The backup service writes the hour its day starts and the zone it counts in when it starts.
const schedule = Schema.fromJsonString(Schema.Struct({
  format,
  hour: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 23 })),
  zone: Schema.NonEmptyString.check(Schema.isMaxLength(64))
}))

// The next instant after `now` at `hour` o'clock in `zone`, or undefined for a zone this runtime does not know.
const nextBackup = (now: number, hour: number, zone: string) => {
  const local = DateTime.makeZoned(now, { timeZone: zone })
  if (local._tag === "None") return undefined

  const today = DateTime.setParts(local.value, { hour, minute: 0, second: 0, millisecond: 0 })

  return DateTime.toEpochMillis(DateTime.toEpochMillis(today) > now ? today : DateTime.add(today, { days: 1 }))
}

const readSchedule = Effect.fnUntraced(function*(path: string, now: number) {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(path))) return undefined

  const info = yield* fs.lstat(path)
  if (info.type !== "File" || info.size > 256) return undefined

  const { hour, zone } = yield* Schema.decodeUnknownEffect(schedule)(yield* fs.readFileString(path))

  return nextBackup(now, hour, zone)
})

const matchingKit = Effect.fnUntraced(function*(directory: string, generation: string) {
  const fs = yield* FileSystem.FileSystem

  for (const file of ["generation", "saved"]) {
    const path = join(directory, file)
    const info = yield* fs.lstat(path)
    if (info.type !== "File" || info.size > 64 || (yield* fs.readFileString(path)).trim() !== generation) return false
  }

  return true
})

const read = Effect.fnUntraced(function*(path: string, now: number, maximumAge: number) {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(path))) return { at: -1, status: -1 }

  const info = yield* fs.lstat(path)
  if (info.type !== "File" || info.size > 1024) return { at: -1, status: 0 }

  const report = yield* Schema.decodeUnknownEffect(receipt)(yield* fs.readFileString(path))
  if ((report.last ?? 0) > report.at || report.at > now || (report.ok && !report.snapshot)) return { at: -1, status: 0 }

  const status = !report.ok ? 0 : now - report.at >= maximumAge ? 2 : 1
  return { at: report.at, status, receipt: report }
})

/**
 * Distinguish absent (-1), failing (0), fresh (1) and stale (2) observations. Receipts and the inventory carry
 * `format: 1`. One of another format reads as failing.
 * Only timestamps, counts and numeric verdicts cross the owner API boundary.
 * The Core repository also reports `next_backup_ms`, when the next scheduled backup starts, once the backup service
 * has recorded its schedule.
 * Without a managed archive, the Core repository also reports `offsite_status`: 1 when the repository itself is
 * remote, otherwise -1, so a host-only backup never reads as healthy.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const externalReports = Effect.gen(function*() {
  const { repositories, reportDirectory: root, managedArchive: managed } = yield* RecoveryConfig

  const values: Record<string, number> = {}
  if (!repositories.length) return values

  const now = yield* Clock.currentTimeMillis

  for (const name of repositories) {
    const prefix = "external_" + name + "_"
    const details = yield* readInventory(join(root, name, "inventory.json")).pipe(Effect.result)
    const info = details._tag === "Success" && details.success && details.success.at <= now
      ? details.success
      : undefined
    if (info) {
      const { at, bytes, remote, databases } = info
      values[prefix + "inventory_ms"] = at
      values[prefix + "repository_bytes"] = bytes
      values[prefix + "remote"] = remote
      for (const db of databases) {
        values[prefix + "database_" + db.name + "_bytes"] = db.bytes
        values[prefix + "database_" + db.name + "_connections"] = db.connections
      }
    }
    if (name === "core") {
      const next = yield* readSchedule(join(root, name, "schedule.json"), now).pipe(
        Effect.orElseSucceed(() => undefined)
      )
      if (next !== undefined) values[prefix + "next_backup_ms"] = next
    }
    // A managed archive proves its off-site copy with the replica stage instead.
    if (name === "core" && !managed) values[prefix + "offsite_status"] = info?.remote === 1 ? 1 : -1

    let current: string | undefined
    const stages = ["snapshot", "check", "restore"]
    if (managed && name === "core") stages.push("replica")
    for (const kind of stages) {
      const limit = kind === "restore" ? 8 * 86400000 : 26 * 3600000
      const result = yield* read(join(root, name, kind + ".json"), now, limit).pipe(Effect.result)
      const report = result._tag === "Success" ? result.success : { at: -1, status: 0 }
      const evidence = "receipt" in report ? report.receipt : undefined
      const snapshot = evidence?.snapshot

      if (kind === "snapshot") {
        current = snapshot
        if (name === "core" || info?.generation) {
          const linked = !!snapshot && snapshot === info?.snapshot
          const matches = linked && info?.generation &&
            (yield* matchingKit(join(root, name + "-kit"), info.generation).pipe(Effect.orElseSucceed(() => false)))
          values[prefix + "kit_status"] = Number(!!matches)
          values[prefix + "objects_status"] = Number(
            !!(linked && info?.complete && info.copied !== undefined && info.expected === info.copied)
          )
          values[prefix + "objects"] = info?.copied ?? -1
          values[prefix + "expected"] = info?.expected ?? -1
          values[prefix + "object_bytes"] = info?.objectBytes ?? -1
          values[prefix + "listed"] = Number(!!info?.listed)
          values[prefix + "point_bytes"] = info?.points ?? -1
          values[prefix + "gap_seconds"] = info?.boundary && info.boundary <= info.at ?
            Math.floor((now - info.boundary) / 1000) :
            -1
        }
      }
      if (evidence) {
        values[prefix + kind + "_last_ms"] = evidence.last ?? (evidence.ok ? report.at : -1)
        values[prefix + kind + "_seconds"] = evidence.last === 0 ? -1 : evidence.duration ?? -1
        values[prefix + kind + "_reason"] = reasons.indexOf(evidence.reason ?? "none")
      }
      if (kind === "replica" && evidence) values[prefix + "oldest_ms"] = evidence.oldest ?? 0
      if (kind === "restore") values[prefix + "restore_latest"] = Number(!!current && current === snapshot)

      values[prefix + kind + "_ms"] = report.at
      values[prefix + kind + "_status"] =
        (kind === "check" || kind === "replica") && report.status === 1 && current !== snapshot
          ? 2
          : report.status
    }
  }

  return values
})
