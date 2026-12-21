/**
 * Schedules, the runs one submitted, and the owner's controls on one schedule.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Option, Schema } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { Occurrence, Schedule } from "../model/schedule.ts"
import { runsAtom } from "./runs.ts"

const decodeSchedules = Schema.decodeUnknownEffect(Schema.Array(Schedule))
const decodeOccurrences = Schema.decodeUnknownEffect(Schema.Array(Occurrence))

/**
 * Every schedule.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const schedulesAtom = previewQuery<ReadonlyArray<Schedule>, unknown>(
  EnvoyosApiClient.query("schedules", "list", {
    query: {},
    reactivityKeys: queryKeys.schedules.list,
    timeToLive: "1 minute"
  }),
  (preview, get) => preview.list(previewView("schedules"), get).pipe(Effect.flatMap(decodeSchedules))
)

/**
 * The runs one schedule submitted, newest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const scheduleHistoryAtom = Atom.family((id: string) =>
  previewQuery<ReadonlyArray<Occurrence>, unknown>(
    EnvoyosApiClient.query("schedules", "history", {
      params: { id },
      reactivityKeys: queryKeys.schedules.detail(id),
      timeToLive: "1 minute"
    }),
    (preview, get) => preview.detail(previewView("schedules", id), get).pipe(Effect.flatMap(decodeOccurrences))
  )
)

/**
 * The revision the owner saw. The server refuses a change made on an older revision.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Revision {
  readonly revision: number
}

const previewChange = (id: string, get: Atom.FnContext) => {
  // Preview submits the run for the schedule's job, so it reads the job from the list the owner acted on.
  const job = Option.match(AsyncResult.value(get(schedulesAtom)), {
    onNone: () => undefined,
    onSome: (schedules) => schedules.find((schedule) => schedule.id === id)?.job
  })

  return { row: { id, job }, params: { id }, key: crypto.randomUUID(), value: "" }
}

const refreshPreview = (get: Atom.FnContext) =>
  Effect.sync(() => {
    get.refresh(schedulesAtom)
    get.refresh(runsAtom(""))
  })

const control = (id: string, action: "pause" | "resume") =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<Revision>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        yield* client.schedules[action]({ params: { id }, payload }).pipe(
          endpointWrite(queryKeys.schedules.changed(id))
        )
      })
    ),
    (_input, preview, get) =>
      preview.write(action)(previewChange(id, get), get).pipe(Effect.andThen(refreshPreview(get)))
  ).pipe(Atom.setIdleTTL(0))

/**
 * Stop submitting new runs until the owner resumes the schedule.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const pauseSchedule = Atom.family((id: string) => control(id, "pause"))

/**
 * Submit runs again from the next occurrence.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const resumeSchedule = Atom.family((id: string) => control(id, "resume"))

/**
 * Submit one run now. Pass a fresh key per request; repeating a key repeats nothing.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const triggerSchedule = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly key: string }>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        yield* client.schedules.trigger({ params: { id }, payload }).pipe(
          endpointWrite([...queryKeys.schedules.changed(id), ...queryKeys.runs.list])
        )
      })
    ),
    (_input, preview, get) =>
      preview.write("trigger")(previewChange(id, get), get).pipe(Effect.andThen(refreshPreview(get)))
  ).pipe(Atom.setIdleTTL(0))
)
