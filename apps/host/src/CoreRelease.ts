/**
 * Publish signed release choices and recover the committed Core slot after an interrupted change.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { ReleaseSchedule, ReleaseStatus } from "@envoyos/protocol/Installation"
import { Clock, Console, Effect, FileSystem, Option, Schema } from "effect"
import { createHmac, timingSafeEqual } from "node:crypto"
import { constants, open } from "node:fs/promises"

import { operatorHost } from "./AppOperator.ts"
import { reconcile } from "./AppReconcile.ts"
import { HostStateInvalid } from "./HostError.ts"
import { type Host, installation, type State, upgradeProblem } from "./Installation.ts"
import { compareVersions, type Release } from "./Manifest.ts"
import { runtime } from "./Runtime.ts"
import { write } from "./StateFile.ts"
import { retire } from "./Volumes.ts"

const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

const unwritable = (file: string) =>
  new HostStateInvalid({ message: "Cannot update " + file + " in the installation directory.", file })

const present = (file: string) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    return yield* fs.exists(file)
  }).pipe(Effect.mapError(() => unreadable(file)))

const decodeFile = <S extends Schema.Top>(schema: S, file: string) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(schema))(yield* fs.readFileString(file))
  }).pipe(Effect.mapError(() => unreadable(file)))

// Run only after Core starts. A stopped server must not turn a completed request into a failure.
/**
 * Reconcile the installation's applications when any are installed.
 * @internal
 */
export const reconcileApplications = Effect.fnUntraced(
  function*(host: Host) {
    if (!(yield* present("state/applications/" + host.config.project))) return

    yield* reconcile(yield* operatorHost(host.config.project, host.address?.domain ?? host.config.domain))
  },
  Effect.catch((error) => Console.error("Skipped application reconcile:", error))
)

/**
 * The file that holds an approved update schedule.
 * @internal
 */
export const scheduleFile = "state/scheduled-update.json"

const approval = Schema.Struct({ ...ReleaseSchedule.fields, from: Schema.String, digest: Schema.String })

/**
 * The approved update schedule, if any.
 * @internal
 */
export const scheduled = Effect.gen(function*() {
  if (!(yield* present(scheduleFile))) return null
  return yield* decodeFile(approval, scheduleFile)
})

/**
 * The last verified release check, if any.
 * @internal
 */
export const lastCheck = Effect.gen(function*() {
  if (!(yield* present("checked.json"))) return null
  return yield* decodeFile(Schema.Struct({ signed: Schema.String, at: Schema.Number }), "checked.json")
})

/**
 * The digest an owner approves to move from one release to another.
 * @internal
 */
export const releaseApproval = (active: Release, next: Release) => sha256Hex(JSON.stringify([active, next]))

/**
 * Whether two releases share the same migration history.
 * @internal
 */
export const sameSchema = (active: Release, prior: Release) =>
  JSON.stringify(prior.migrations) === JSON.stringify(active.migrations)

/**
 * Publish the installation's release status and a message to Console.
 * @internal
 */
export const publish = Effect.fnUntraced(function*(message: string, running = false) {
  const host = yield* installation
  if (!host.active || !host.state) return

  const previous = host.state.previous ? yield* host.validate(host.state.previous) : null
  const last = yield* lastCheck
  const plan = yield* scheduled
  const next = last ? yield* host.verify(last.signed) : null
  const available = next && next.channel === host.config.channel && next.version !== host.active.version &&
      !upgradeProblem(host.active, next)
    ? next
    : null

  const status = yield* Schema.decodeUnknownEffect(ReleaseStatus)({
    channel: host.config.channel,
    mode: host.config.mode,
    scheduled: plan ? { version: plan.version, zone: plan.zone, hour: plan.hour, paused: plan.paused } : null,
    version: host.active.version,
    available: available?.version ?? null,
    checkedAt: last?.at ?? null,
    result: message,
    ...(running ? { progress: message } : {}),
    ...(previous && compareVersions(previous.version, host.active.version) < 0
      ? {
        rollback: {
          version: previous.version,
          approval: releaseApproval(host.active, previous),
          compatible: sameSchema(host.active, previous)
        }
      }
      : {}),
    ...(available ?
      {
        approval: releaseApproval(host.active, available),
        notes: "Signed revision " + available.revision
      } :
      {}),
    migrations: available ? available.migrations.length - host.active.migrations.length : 0
  }).pipe(
    Effect.mapError(() =>
      new HostStateInvalid({ message: "Cannot publish the release status.", file: "control/status.json" })
    )
  )
  yield* write("control/status.json", status, 0o644)
})

/**
 * The file that holds a queued control request.
 * @internal
 */
export const requestFile = "control/request.json"

// Keep the queue occupied until completion and inspect the same inode we read.
const readFile = Effect.tryPromise({
  // oxlint-disable-next-line envoyos/no-async-function -- adapts node:fs/promises, since FileSystem cannot open with O_NOFOLLOW
  try: async () => {
    const fd = await open(requestFile, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const info = await fd.stat({ bigint: true })
      if (!info.isFile() || info.size > 2048) throw new Error("Invalid host request.")
      const buffer = Buffer.alloc(2049)
      const { bytesRead } = await fd.read(buffer)
      if (BigInt(bytesRead) !== info.size) throw new Error("Host request changed.")
      return { raw: buffer.toString("utf8", 0, bytesRead), inode: String(info.ino) }
    } finally {
      await fd.close()
    }
  },
  catch: () => new HostStateInvalid({ message: "The control request is not a small regular file.", file: requestFile })
})

const envelope = Schema.fromJsonString(Schema.Struct({ payload: Schema.String, mac: Schema.String }))

/**
 * Read the pending request and return its payload only when its MAC proves the server wrote it. Any local account
 * can create files in `control/`, so a request without a valid MAC is removed and triggers nothing.
 * @internal
 */
export const readRequest = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { raw, inode } = yield* readFile
  const key = Buffer.from(
    (yield* fs.readFileString("secrets/control_key").pipe(Effect.mapError(() => unreadable("secrets/control_key"))))
      .trim(),
    "hex"
  )
  const body = Schema.decodeUnknownOption(envelope)(raw)

  if (Option.isSome(body)) {
    const expected = createHmac("sha256", key).update(body.value.payload).digest()
    const mac = Buffer.from(body.value.mac, "base64url")

    if (mac.length === expected.length && timingSafeEqual(mac, expected)) return { payload: body.value.payload, inode }
  }

  yield* removeRequest(inode)
  yield* Console.error("Removed a control request that failed authentication.")

  return null
})

const journal = "state/core-transition.json"

const transition = Schema.Struct({
  action: Schema.Literals(["update", "rollback", "restore"]),
  version: Schema.String,
  request: Schema.NullOr(Schema.String)
})

/**
 * Record the start of a core transition.
 * @internal
 */
export const beginTransition = (entry: typeof transition.Type) => write(journal, entry)

/**
 * Commit a cutover, then record the volumes the previous state referenced and the new one does not.
 * @internal
 */
export const commitSlot = Effect.fnUntraced(function*(before: State, after: State) {
  yield* write("state.json", after)

  const kept = [after.current.volume, after.previous?.volume]
  const dropped = [before.current.volume, before.previous?.volume].filter((volume) => volume !== undefined)
  yield* retire(dropped.filter((volume) => !kept.includes(volume)), "displaced")
})

/**
 * Remove the control request when it is still the one that was read.
 * @internal
 */
export const removeRequest = Effect.fnUntraced(function*(request: string) {
  const fs = yield* FileSystem.FileSystem

  yield* Effect.gen(function*() {
    if (yield* fs.exists(requestFile)) {
      const inode = (yield* fs.lstat(requestFile)).ino

      if (inode._tag === "Some" && String(inode.value) === request) yield* fs.remove(requestFile)
    }
  }).pipe(Effect.mapError(() => unwritable(requestFile)))
})

/**
 * Clear the transition journal and the request that started it.
 * @internal
 */
export const finishTransition = Effect.fnUntraced(function*(request: string | null) {
  const fs = yield* FileSystem.FileSystem

  if (request) yield* removeRequest(request)
  yield* fs.remove(journal).pipe(Effect.mapError(() => unwritable(journal)))
})

/**
 * Resume or roll back an interrupted core transition, and report whether one ran.
 * @internal
 */
export const resumeCore = Effect.fnUntraced(function*(host: Host) {
  if (!host.state || !host.active || !(yield* present(journal))) return false

  const entry = yield* decodeFile(transition, journal)
  const stack = yield* runtime(host, host.state.current)

  // Only state.json commits a cutover. Never replay migrations, even if the request survived.
  yield* stack.start
  yield* reconcileApplications(host)
  if (entry.action === "update" && host.active.version !== entry.version) {
    yield* write("state/failed-update.json", { version: entry.version, at: yield* Clock.currentTimeMillis })
  }

  yield* publish("Interrupted " + entry.action + ". Restarted version " + host.active.version + ".")
  yield* finishTransition(entry.request)

  return true
})
