/**
 * One pass of the host loop: resume an interrupted transition, run a queued control request, then a due scheduled
 * update or the periodic release check.
 * @stability unstable
 * @since 0.0.1
 */
import { ReleaseAction } from "@envoyos/protocol/Installation"
import { Clock, Effect, FileSystem, Schema } from "effect"

import {
  publish,
  readRequest,
  releaseApproval,
  removeRequest,
  requestFile,
  resumeCore,
  scheduled,
  scheduleFile
} from "./CoreRelease.ts"
import { automatic, check, install, removeSchedule, unreadable } from "./CoreUpdate.ts"
import { inWindow } from "./Feed.ts"
import { HostPrecondition, HostStateInvalid } from "./HostError.ts"
import { candidate, installation } from "./Installation.ts"
import { operate } from "./Lifecycle.ts"
import { write } from "./StateFile.ts"
import { pruneAfterBackup } from "./Volumes.ts"

/**
 * Run one pass of the host loop.
 * @internal
 */
export const tick = Effect.gen(function*() {
  const host = yield* installation
  if (!host.state) {
    return yield* new HostPrecondition({ message: "This host has no installed release.", next: "Run envoyos deploy." })
  }

  const fs = yield* FileSystem.FileSystem

  if (yield* resumeCore(host)) return

  if (yield* fs.exists(requestFile).pipe(Effect.mapError(() => unreadable(requestFile)))) {
    const request = yield* readRequest.pipe(
      Effect.tapError(() =>
        fs.remove(requestFile, { force: true }).pipe(
          Effect.mapError(() =>
            new HostStateInvalid({ message: "Cannot remove the rejected control request.", file: requestFile })
          )
        )
      )
    )
    if (!request) return

    const { payload, inode } = request

    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ReleaseAction))(payload).pipe(
      Effect.mapError(() =>
        new HostStateInvalid({ message: "The control request is not a known host action.", file: requestFile })
      ),
      Effect.flatMap((request) => operate(host, request, inode)),
      Effect.tapError(() => publish("Request failed. Check the host logs.")),
      Effect.ensuring(removeRequest(inode).pipe(Effect.orDie))
    )
  }

  yield* pruneAfterBackup(host)

  const now = yield* Clock.currentTimeMillis
  const plan = yield* scheduled
  if (plan) {
    if (host.active?.version === plan.version) {
      yield* removeSchedule
      return yield* publish("Installed " + plan.version + ".")
    }

    if (plan.paused) return

    // The schedule file is host state, so a zone the runtime does not know fails this tick instead of throwing.
    const due = yield* Effect.try({
      try: () => inWindow(plan, now),
      catch: () =>
        new HostStateInvalid({ message: "The scheduled update has an unknown time zone.", file: scheduleFile })
    })
    if (!due) return

    // Hold the approval before touching the stack. Even a crash must not repeat a migration.
    yield* write(scheduleFile, { ...plan, paused: true })

    return yield* Effect.gen(function*() {
      yield* publish("Rechecking scheduled version " + plan.version + ".")

      const next = yield* candidate(host)
      if (
        host.active?.version !== plan.from || next.release.version !== plan.version ||
        releaseApproval(host.active, next.release) !== plan.digest
      ) {
        return yield* publish("Scheduled release changed. Cancel the schedule and review again.")
      }

      yield* write("checked.json", { signed: next.signed, at: now })
      yield* install(host, next)
      yield* removeSchedule
      yield* publish("Installed " + plan.version + ".")
    }).pipe(
      Effect.onError(() =>
        publish("Scheduled installation paused. Check the host logs before trying again.").pipe(Effect.orDie)
      )
    )
  }

  for (const path of ["checked.json", "state/failed-check.json"]) {
    if (!(yield* fs.exists(path).pipe(Effect.mapError(() => unreadable(path))))) continue
    const { mtime } = yield* fs.stat(path).pipe(Effect.mapError(() => unreadable(path)))
    if (mtime._tag === "Some" && now - mtime.value.getTime() < 6 * 3600000) return
  }

  // The first scheduled check can fail before a verified release exists.
  const failed = Effect.gen(function*() {
    yield* write("state/failed-check.json", { at: now })
    yield* publish("Scheduled update failed. Check the host logs.")
  })

  yield* (host.config.mode === "auto" ? automatic(host) : check(host)).pipe(
    Effect.onError(() => failed.pipe(Effect.orDie))
  )
})
