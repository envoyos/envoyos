// The background's front door for what tabs capture: stamps each record with when, as which X account and by which
// build, counts it, keeps it on this computer for as long as the settings say, and hands it to the uploader unless
// offline. Also the status the popup and the options page show, and the sweep that forgets what is past keeping.
import { RECORD_VERSION } from "@envoyos/tide-domain/capture/Capture"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Archive } from "../archive/Archive.ts"
import type { PageRecord } from "../capture/PageRecord.ts"
import { HOUR_MINUTES, todayOf } from "../shared/Counts.ts"
import { dayOf, offsetAt, startOfDay } from "../shared/Day.ts"
import { keepMsOf, readSettings } from "../shared/Settings.ts"
import type { Status } from "../shared/Status.ts"
import { isWanted } from "./Batches.ts"
import type { CaptureRecord } from "./Queue.ts"
import { Tally } from "./Tally.ts"
import { Uploader } from "./Uploader.ts"
import { viewerIdOf } from "./Viewer.ts"

/** The tally keeps a week of minutes. */
const TALLY_DAYS = 7

// The X account signed in now: X's `twid` cookie holds its id (and nothing else tide reads). A browser without the
// cookies API (it may be missing in Orion) captures as signed out rather than not at all.
export const signedInViewer = Effect.promise(async () => {
  if (chrome.cookies?.get === undefined) return null
  const cookie = await chrome.cookies.get({ url: "https://x.com", name: "twid" }).catch(() => null)
  return viewerIdOf(cookie?.value)
})

export class Recorder extends Context.Service<Recorder, {
  /** Takes what a tab captured: only what the settings keep, stamped, counted, kept and queued. */
  readonly capture: (records: ReadonlyArray<PageRecord>, viewerHandle: string | undefined) => Effect.Effect<void>
  /** Forgets kept records past the keep-local duration (never those captured offline) and old counts. */
  readonly sweep: Effect.Effect<void>
  readonly status: Effect.Effect<Status>
}>()("@envoyos/tide-extension/Recorder") {
  static readonly layer = Layer.effect(
    Recorder,
    Effect.gen(function*() {
      const archive = yield* Archive
      const tally = yield* Tally
      const uploader = yield* Uploader
      const version = chrome.runtime.getManifest().version

      const capture = Effect.fn("Recorder.capture")(function*(
        records: ReadonlyArray<PageRecord>,
        viewerHandle: string | undefined
      ) {
        const settings = yield* Effect.promise(readSettings)
        const wanted = records.filter((record) => isWanted(record, settings))
        if (wanted.length === 0) return

        const capturedAt = Date.now()
        const viewerId = yield* signedInViewer
        const stamped = wanted.map((record) =>
          ({
            ...record,
            capturedAt,
            viewerId,
            ...(viewerHandle === undefined || viewerId === null ? {} : { viewerHandle }),
            extensionVersion: version,
            recordVersion: RECORD_VERSION
          }) as CaptureRecord
        )

        yield* tally.add(stamped, viewerId === null ? null : viewerHandle ?? null, offsetAt(capturedAt))
        if (settings.offline || settings.keepLocal !== "off") yield* archive.add(stamped, settings.offline)
        if (!settings.offline) yield* uploader.enqueue(stamped)
      })

      const sweep = Effect.gen(function*() {
        const settings = yield* Effect.promise(readSettings)
        const now = Date.now()
        yield* archive.prune(
          settings.keepLocal === "off" ? Number.POSITIVE_INFINITY : now - keepMsOf(settings.keepLocal)
        )
        yield* tally.prune(now - TALLY_DAYS * 86_400_000, dayOf(now, offsetAt(now)))
      }).pipe(Effect.withSpan("Recorder.sweep"))

      const status = Effect.gen(function*() {
        const settings = yield* Effect.promise(readSettings)
        const now = Date.now()
        const dayStart = startOfDay(now, offsetAt(now))
        const minutes = yield* tally.since(Math.min(dayStart, now - HOUR_MINUTES * 60_000))
        const viewers = yield* tally.viewers
        return {
          ...(yield* uploader.status),
          paused: settings.paused,
          offline: settings.offline,
          keepLocal: settings.keepLocal,
          kept: yield* archive.totals,
          today: todayOf(minutes, viewers, { dayStart, now }),
          handles: [...viewers].map(([viewerId, { handle }]) => ({ viewerId, handle }))
        } satisfies Status
      }).pipe(Effect.withSpan("Recorder.status"))

      return Recorder.of({ capture, sweep, status })
    })
  )
}
