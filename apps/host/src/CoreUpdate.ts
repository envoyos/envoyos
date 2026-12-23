/**
 * Check, install and automatically apply core releases. An update keeps the active slot until the copy on a fresh
 * volume is healthy.
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Console, Effect, FileSystem, Schema } from "effect"

import { prepared, saveEnvironment } from "./Configuration.ts"
import {
  beginTransition,
  commitSlot,
  finishTransition,
  publish,
  reconcileApplications,
  resumeCore,
  scheduleFile
} from "./CoreRelease.ts"
import { HostStateInvalid } from "./HostError.ts"
import { candidate, type Host, installation, type Slot } from "./Installation.ts"
import { capacity, freshVolume, restored, snapshot } from "./Recovery.ts"
import { runtime } from "./Runtime.ts"
import { write } from "./StateFile.ts"
import { retire } from "./Volumes.ts"

const failedUpdate = Schema.fromJsonString(Schema.Struct({ version: Schema.String, at: Schema.Number }))

const failedFile = "state/failed-update.json"

/**
 * The failure for a state file the agent cannot read.
 * @internal
 */
export const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

/**
 * Delete the update schedule file.
 * @internal
 */
export const removeSchedule = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  yield* fs.remove(scheduleFile)
}).pipe(
  Effect.mapError(() =>
    new HostStateInvalid({
      message: "Cannot remove " + scheduleFile + " in the installation directory.",
      file: scheduleFile
    })
  )
)

/**
 * Fetch and verify the channel's current release, record the check and print the proposed change.
 * @internal
 */
export const check = Effect.fnUntraced(function*(host: Host) {
  const next = yield* candidate(host)
  yield* write("checked.json", { signed: next.signed, at: yield* Clock.currentTimeMillis })

  const release = next.release
  yield* Console.log(JSON.stringify(
    {
      installed: host.active?.version ?? null,
      version: release.version,
      channel: release.channel,
      migrations: release.migrations.slice(host.active?.migrations.length ?? 0),
      revision: release.revision,
      images: release.images
    },
    null,
    2
  ))
  yield* publish("Checked for updates.")

  return next
})

/**
 * Start `target` on a fresh install, or move the running stack to it through a verified backup copy. A failed move
 * keeps the new volume for review and resumes the previous slot.
 * @internal
 */
export const launch = Effect.fnUntraced(
  function*(original: Host, target: Slot, restoreId?: string, request: string | null = null) {
    const release = yield* original.validate(target)
    const host = original.state ? original : yield* prepared(original)
    if (!host.state) yield* saveEnvironment(host)

    if (request) {
      yield* publish("Preparing signed images and checking capacity for version " + release.version + ".", true)
    }

    const stack = yield* runtime(host, target)
    yield* stack.prepare

    if (!host.state) {
      if (restoreId) {
        const copy = yield* restored(host, restoreId, { ...target, volume: freshVolume(host) })
        yield* copy.stack.start
        yield* write("state.json", { current: copy.current, previous: null })
      } else {
        yield* stack.up("postgres")
        yield* stack.compose(["run", "--rm", "-T", "provision"])
        yield* stack.migrate
        yield* stack.start
        yield* write("state.json", { current: target, previous: null })
      }

      return yield* reconcileApplications(host)
    }

    const state = host.state
    const before = yield* runtime(host, state.current)
    const volume = restoreId ? freshVolume(host) : target.volume

    yield* capacity(before)
    yield* before.checkPlatform(release.version, true)
    yield* beginTransition({ action: restoreId ? "restore" : "update", version: release.version, request })

    yield* Effect.gen(function*() {
      yield* before.retainImages
      yield* publish("Stopping services to verify a database backup.", true)
      yield* before.stop

      const backup = yield* snapshot(before, state, restoreId)
      yield* publish("Restoring the verified backup on a fresh volume.", true)
      const copy = yield* restored(host, restoreId ?? backup, { ...target, volume })

      if (!restoreId) {
        yield* publish("Migrating the database copy for version " + release.version + ".", true)
        yield* copy.stack.migrate
      }

      yield* publish("Checking service health on version " + release.version + ".", true)
      yield* copy.stack.start
      yield* commitSlot(state, { current: copy.current, previous: state.current })
      yield* reconcileApplications(host)
    }).pipe(
      Effect.tapError(() =>
        Console.error(
          "Kept database volume " + volume + " for review. envoyos volumes prune removes it after 7 days."
        ).pipe(
          // Only a failure after the stack stopped costs downtime, so only it stops automatic retries of the version.
          Effect.andThen(Clock.currentTimeMillis),
          Effect.flatMap((at) => write(failedFile, { version: release.version, at })),
          Effect.andThen(retire([volume], "failed-update")),
          Effect.andThen(installation),
          Effect.flatMap(resumeCore),
          // A failed rollback is logged, so the update error is the one the owner sees.
          Effect.catchCause((cause) => Effect.logError("Rollback failed", cause))
        )
      )
    )
  }
)

/**
 * Install a checked release unless it is already active.
 * @internal
 */
export const install = Effect.fnUntraced(
  function*(host: Host, next: Effect.Success<ReturnType<typeof candidate>>, request: string | null = null) {
    if (host.active?.version === next.release.version) return

    yield* launch(host, { signed: next.signed, volume: freshVolume(host) }, undefined, request)
    yield* publish("Installed " + next.release.version + ".")
    if (host.state) yield* finishTransition(request)
  }
)

/**
 * Check for a release and install it, skipping a version whose update failed after it stopped the stack. Each such
 * attempt costs downtime and a database copy, so automatic mode tries it once. A failure before the stop, such as an
 * image pull during a registry outage, is retried at the next check.
 * @internal
 */
export const automatic = Effect.fnUntraced(function*(host: Host) {
  const fs = yield* FileSystem.FileSystem
  const next = yield* check(host)
  const version = next.release.version
  const file = failedFile
  const failed = (yield* fs.exists(file).pipe(Effect.mapError(() => unreadable(file))))
    ? yield* fs.readFileString(file).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(failedUpdate)),
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the failed update record.", file }))
    )
    : null

  if (failed?.version === version) {
    return yield* publish("Automatic update to " + version + " failed earlier. Apply it manually.")
  }

  yield* install(host, next)
})
