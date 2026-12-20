/**
 * Execution projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { RunId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"
import { executionRunsAtom } from "../../../atoms/runs.ts"

import type { Projection } from "../../../atoms/context.ts"

const automationAtom = EnvoyosApiClient.query("events", "rules", { reactivityKeys: queryKeys.events.list })

const eventsListAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("events", "list", {
    query: before ? { before } : {},
    reactivityKeys: queryKeys.events.list
  })
)

const workerPolicies = EnvoyosApiClient.query("execution", "policies", { reactivityKeys: queryKeys.runs.list })

const executionJobsAtom = EnvoyosApiClient.query("execution", "jobs", {
  reactivityKeys: queryKeys.runs.list
})

const executionApprovalsAtom = EnvoyosApiClient.query("execution", "approvals", {
  reactivityKeys: queryKeys.runs.list
})

const schedulesListAtom = EnvoyosApiClient.query("schedules", "list", {
  reactivityKeys: queryKeys.schedules.list
})

const eventsProjection: Projection = ({ before }, get) => get.result(eventsListAtom(before))

const run = Schema.decodeUnknownEffect(RunId)

const executionRunAtom = Atom.family((id: RunId) =>
  EnvoyosApiClient.query("execution", "inspect", { params: { id }, reactivityKeys: queryKeys.runs.detail(id) })
)

const queuesProjection: Projection = Effect.fnUntraced(function*({ page, id }, get) {
  if (page === "runs" && id) return [yield* get.result(executionRunAtom(yield* run(id)))]

  const runs = yield* get.result(executionRunsAtom)
  return page === "runs"
    ? runs
    : runs.filter((item) => ["queued", "dispatching", "running", "waiting_capacity", "retrying"].includes(item.status))
})

/**
 * Read execution endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const executionQueries = {
  automations: (_view, get) => get.result(automationAtom).pipe(Effect.map((value) => [value])),
  "activity": eventsProjection,
  "events": eventsProjection,
  "workflows": (_view, get) => get.result(executionJobsAtom),
  "runs": queuesProjection,
  "queues": queuesProjection,
  "approvals": Effect.fnUntraced(function*(_view, get) {
    return (yield* get.result(executionApprovalsAtom)).map((item) => ({
      ...item,
      status: item.decision ?? "Pending"
    }))
  }),
  "schedules": (_view, get) => get.result(schedulesListAtom)
} satisfies Record<string, Projection>

const journalAtom = Atom.family((id: RunId) =>
  EnvoyosApiClient.query("execution", "journal", { params: { id }, reactivityKeys: queryKeys.runs.detail(id) })
)

const executionAttemptsAtom = Atom.family((id: RunId) =>
  EnvoyosApiClient.query("execution", "attempts", { params: { id }, reactivityKeys: queryKeys.runs.detail(id) })
)

const executionProgressAtom = Atom.family((id: RunId) =>
  EnvoyosApiClient.query("execution", "progress", { params: { id }, reactivityKeys: queryKeys.runs.detail(id) })
)

const runOriginAtom = Atom.family((id: RunId) =>
  EnvoyosApiClient.query("dashboard", "runOrigin", {
    params: { id },
    reactivityKeys: queryKeys.runs.detail(id)
  })
)

const schedulesHistoryAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("schedules", "history", { params: { id }, reactivityKeys: queryKeys.schedules.detail(id) })
)

const eventsDeliveriesAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("events", "deliveries", { params: { id }, reactivityKeys: queryKeys.events.detail(id) })
)

const runDetails: Projection = Effect.fnUntraced(function*(view, get) {
  const id = yield* run(view.id)
  const [attempts, updates, origin] = yield* Effect.all([
    get.result(executionAttemptsAtom(id)),
    get.result(executionProgressAtom(id)),
    get.result(runOriginAtom(id))
  ], { concurrency: "unbounded" })

  const timeline = [...attempts.map((item) => ({ ...item, at: item.started })), ...updates]
  return [...origin, ...timeline.sort((left, right) => left.at - right.at)]
})

const eventDetails: Projection = ({ id }, get) => get.result(eventsDeliveriesAtom(id))

/**
 * Related records loaded when the inspector opens.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const executionDetails = {
  runs: (view, get) =>
    view.journalGeneration === undefined
      ? runDetails(view, get)
      : run(view.id).pipe(
        Effect.flatMap((id) => get.result(journalAtom(id))),
        Effect.map((journal) => [journal])
      ),
  queues: (view, get) => view.id === "policies" ? get.result(workerPolicies) : runDetails(view, get),
  events: eventDetails,
  schedules: ({ id }, get) => get.result(schedulesHistoryAtom(id))
} satisfies Record<string, Projection>
