/**
 * Schedules, the runs one submitted, and the owner's controls on one schedule.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * Every schedule.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const schedulesAtom = EnvoyosApiClient.query("schedules", "list", {
  query: {},
  reactivityKeys: queryKeys.schedules.list,
  timeToLive: "1 minute"
})

/**
 * The runs one schedule submitted, newest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const scheduleHistoryAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("schedules", "history", {
    params: { id },
    reactivityKeys: queryKeys.schedules.detail(id),
    timeToLive: "1 minute"
  })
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

const control = (id: string, action: "pause" | "resume") =>
  EnvoyosApiClient.runtime.fn<Revision>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      yield* client.schedules[action]({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.schedules.changed(id))
      )
    })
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
  EnvoyosApiClient.runtime.fn<{ readonly key: string }>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      yield* client.schedules.trigger({ params: { id }, payload }).pipe(
        endpointWrite([...queryKeys.schedules.changed(id), ...queryKeys.runs.list])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
