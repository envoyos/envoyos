/**
 * Retire Core database volumes that no slot references. An update or restore moves PostgreSQL to a fresh volume, and
 * the volume it replaced stays until a later verified backup, or 7 days, proves it is no longer needed.
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Console, Effect, FileSystem, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { type Host, type State, volumeName, write } from "./Installation.ts"

const retiredVolume = Schema.Struct({
  volume: volumeName,
  retiredAt: Schema.Int,
  reason: Schema.Literals(["displaced", "failed-update"])
})

/**
 * A Core database volume no slot references any more. `displaced` volumes held a committed slot. `failed-update`
 * volumes held an update or restore that never committed, or were found without a record.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Retired = typeof retiredVolume.Type

const ledger = Schema.Struct({ checkedAt: Schema.Int, volumes: Schema.Array(retiredVolume) })

const ledgerFile = "state/retired-volumes.json"

/** The owner can inspect a failed update's volume for this long, and a backup that never runs delays nothing more. */
const grace = 7 * 24 * 3600 * 1000

/** The service checks at most this often whether a backup has made a retired volume removable. */
const checkInterval = 3600 * 1000

/**
 * Volumes safe to remove: unreferenced by either slot, and either displaced before the last verified backup or
 * retired at least 7 days ago. Times are Unix milliseconds.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const removable = (
  retired: ReadonlyArray<Retired>,
  state: State,
  lastVerifiedBackup: number | null,
  now: number
): ReadonlyArray<string> => {
  const live = new Set([state.current.volume, state.previous?.volume])

  return retired.filter((row) =>
    !live.has(row.volume) && (
      now - row.retiredAt >= grace ||
      (row.reason === "displaced" && lastVerifiedBackup !== null && lastVerifiedBackup > row.retiredAt)
    )
  ).map((row) => row.volume)
}

const docker = Effect.fnUntraced(function*(args: ReadonlyArray<string>) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make("docker", args, { stdin: "ignore" }))
  const [output, error] = yield* Effect.all([
    Stream.mkString(Stream.decodeText(child.stdout)),
    Stream.mkString(Stream.decodeText(child.stderr))
  ], { concurrency: 2 })

  if ((yield* child.exitCode) !== 0) return yield* Effect.fail(error.trim() || "docker " + args[0] + " failed.")
  return output.trim()
}, Effect.scoped)

const readLedger = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(ledgerFile))) return { checkedAt: 0, volumes: [] as ReadonlyArray<Retired> }

  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ledger))(yield* fs.readFileString(ledgerFile))
})

/**
 * Record volumes that no slot references any more. A volume already on record takes the new time and reason.
 * @internal
 */
export const retire = Effect.fnUntraced(function*(volumes: ReadonlyArray<string>, reason: Retired["reason"]) {
  if (!volumes.length) return

  const now = yield* Clock.currentTimeMillis
  const current = yield* readLedger
  const kept = current.volumes.filter((row) => !volumes.includes(row.volume))

  yield* write(ledgerFile, {
    ...current,
    volumes: [...kept, ...volumes.map((volume) => ({ volume, retiredAt: now, reason }))]
  })
})

// Compose labels the pgdata volume of every slot with the project, whatever name the slot gives it.
const discover = Effect.fnUntraced(function*(project: string) {
  const output = yield* docker([
    "volume",
    "ls",
    "--filter",
    "label=com.docker.compose.project=" + project,
    "--filter",
    "label=com.docker.compose.volume=pgdata",
    "--format",
    "{{.Name}}"
  ])

  return output.split("\n").filter((name) => name.startsWith(project + "-") && Schema.is(volumeName)(name))
})

/** When the backup service last completed a checked backup, or null if it never has or is not running. */
const lastBackup = Effect.fnUntraced(function*(project: string) {
  const backup = yield* docker([
    "ps",
    "--quiet",
    "--filter",
    "label=com.docker.compose.project=" + project,
    "--filter",
    "label=com.docker.compose.service=backup"
  ])
  if (!backup) return null

  const report = yield* docker([
    "exec",
    backup,
    "sh",
    "-c",
    "test ! -s /reports/snapshot.json || cat /reports/snapshot.json"
  ])
  if (!report) return null

  const { last } = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({ last: Schema.Int })))(report)
  return last > 0 ? last : null
})

const survey = Effect.fnUntraced(function*(project: string, state: State) {
  const now = yield* Clock.currentTimeMillis
  const names = yield* discover(project)
  const record = yield* readLedger
  const live = [state.current.volume, state.previous?.volume]
  const known = record.volumes.filter((row) => names.includes(row.volume) && !live.includes(row.volume))
  // A crash between a cutover and its record, or during an update, leaves a volume nothing names.
  const unrecorded = names.filter((name) => !live.includes(name) && !known.some((row) => row.volume === name))

  return {
    now,
    names,
    unrecorded,
    retired: [...known, ...unrecorded.map((volume) => ({ volume, retiredAt: now, reason: "failed-update" as const }))]
  }
})

const sizes = Effect.gen(function*() {
  const output = yield* docker(["system", "df", "--verbose", "--format", "{{json .Volumes}}"])
  const volumes = yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(Schema.NullOr(Schema.Array(Schema.Struct({ Name: Schema.String, Size: Schema.String }))))
  )(output)

  return new Map((volumes ?? []).map((row) => [row.Name, row.Size]))
})

/**
 * Print each Core database volume with its slot or retirement and its size.
 * @internal
 */
export const listVolumes = Effect.fnUntraced(function*(host: Host) {
  if (!host.state) return yield* Effect.fail("Run deploy first.")
  const state = host.state

  const { names, now, retired, unrecorded } = yield* survey(host.config.project, state)
  const size = yield* sizes
  const due = removable(retired, state, retired.length ? yield* lastBackup(host.config.project) : null, now)

  for (const name of names) {
    const row = retired.find((item) => item.volume === name)
    const role = name === state.current.volume
      ? "current"
      : name === state.previous?.volume
      ? "previous"
      : unrecorded.includes(name)
      ? "unrecorded, retired at the next prune"
      : row
      ? row.reason + " " + new Date(row.retiredAt).toISOString()
      : ""

    yield* Console.log([name, role, size.get(name) ?? "unknown size", due.includes(name) ? "removable" : ""].join("\t"))
  }
})

/**
 * Remove the volumes `removable` selects and print each one. Docker refuses a volume a container still uses. That
 * volume stays on record and the command fails after trying the rest.
 * @internal
 */
export const pruneVolumes = Effect.fnUntraced(function*(host: Host) {
  if (!host.state) return yield* Effect.fail("Run deploy first.")
  const state = host.state

  const { now, retired } = yield* survey(host.config.project, state)
  const due = removable(retired, state, retired.length ? yield* lastBackup(host.config.project) : null, now)
  const removed: Array<string> = []
  const failed: Array<string> = []

  for (const volume of due) {
    const result = yield* Effect.result(docker(["volume", "rm", volume]))
    if (result._tag === "Success") {
      removed.push(volume)
      yield* Console.log("Removed database volume " + volume + ".")
    } else failed.push(volume + ": " + result.failure)
  }

  yield* write(ledgerFile, { checkedAt: now, volumes: retired.filter((row) => !removed.includes(row.volume)) })

  if (failed.length) return yield* Effect.fail("Could not remove database volumes. " + failed.join(" "))
  return removed
})

/**
 * Prune at most once an hour from the host service, so a volume goes soon after the backup that makes it removable.
 * A failure is printed and retried at the next check.
 * @internal
 */
export const pruneAfterBackup = Effect.fnUntraced(function*(host: Host) {
  const now = yield* Clock.currentTimeMillis
  const record = yield* readLedger
  if (now - record.checkedAt < checkInterval) return

  yield* write(ledgerFile, { ...record, checkedAt: now })
  yield* pruneVolumes(host).pipe(
    Effect.catch((error) => Console.error("Volume cleanup failed. " + (typeof error === "string" ? error : error._tag)))
  )
})
