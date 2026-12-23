/**
 * The `execution` group: runs, jobs, worker policies and approvals. Reads answer from the world through
 * `executionFixtures`, so the encode test checks what is served. Writes run the same actions the panel dispatches.
 * Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { execution } from "@envoyos/api/Workflows"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { unfinished } from "../../features/execution/model/runStatus.ts"
import {
  approveRun,
  cancelRun,
  changePolicy,
  rejectRun,
  resolveJournal,
  retryRun,
  signalRun
} from "../actions/execution.ts"
import { attemptsOf, dispatchOf, journalOf, type Run, runProgressOf } from "../world/execution.ts"
import type { World } from "../world/World.ts"
import { cursorPage, knownCursor } from "./cursorPage.ts"
import { written } from "./written.ts"

const world = Store.read<World>()

const runsPage = (runs: ReadonlyArray<Run>, before?: string) => cursorPage(runs, before, 100, (run) => run.id)

/**
 * What each simulated read of `execution` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const executionFixtures = {
  execution: {
    // Domain B: execution, activity, access and data
    policies: (world) =>
      world.execution.policies.map((policy) => ({
        ...policy,
        dispatch: dispatchOf(world.execution, policy, world.now)
      })),
    jobs: (world) => world.execution.jobs,
    runs: (world) => runsPage(world.execution.runs),
    approvals: (world) => world.execution.approvals
  }
} satisfies Testing.Fixtures<typeof execution, World>

const runOf = Effect.fnUntraced(function*(id: string, from?: World) {
  const run = (from ?? (yield* world)).execution.runs.find((candidate) => candidate.id === id)
  if (!run) return yield* new Missing({})

  return run
})

/**
 * The `execution` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const executionGroup = HttpApiBuilder.group(EnvoyosApi, "execution", (handlers) =>
  handlers.handleAll({
    // Domain B: execution, activity, access and data
    policies: () => Effect.map(world, executionFixtures.execution.policies),
    policy: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(changePolicy, params.id, payload)
      const { dispatch: _, ...policy } = yield* written(
        executionFixtures.execution.policies(next).find((each) => each.app === params.id)
      )

      return policy
    }),
    jobs: () => Effect.map(world, executionFixtures.execution.jobs),
    job: Effect.fnUntraced(function*({ params }) {
      const job = (yield* world).execution.jobs.find((candidate) =>
        candidate.app === params.app && candidate.name === params.name
      )
      if (!job) return yield* new Missing({})

      return job
    }),
    runs: Effect.fnUntraced(function*({ query }) {
      const { runs } = (yield* world).execution
      const shown = runs.filter((run) =>
        (!query.app || run.app === query.app) && (!query.status || unfinished(run.status))
      )
      // The server looks the cursor's run up and refuses one it does not have.
      if (!knownCursor(runs, query.before, (run) => run.id)) return yield* new Missing({})

      return runsPage(shown, query.before)
    }),
    inspect: ({ params }) => runOf(params.id),
    journal: Effect.fnUntraced(function*({ params }) {
      const journal = journalOf(yield* runOf(params.id))
      if (!journal) return yield* new Missing({})

      return journal
    }),
    resolveJournal: Effect.fnUntraced(function*({ params, payload }) {
      yield* Store.act(resolveJournal, params.id, payload.generation, payload.decision)
    }),
    attempts: ({ params }) => Effect.map(runOf(params.id), attemptsOf),
    progress: ({ params }) => Effect.map(runOf(params.id), runProgressOf),
    cancel: Effect.fnUntraced(function*({ params }) {
      return yield* runOf(params.id, yield* Store.act(cancelRun, params.id))
    }),
    // Console opens the retry the key names, new or made by an earlier attempt with the same key.
    retry: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(retryRun, params.id, payload.key)

      return yield* runOf(yield* written(next.execution.retries[params.id + ":" + payload.key]), next)
    }),
    signal: Effect.fnUntraced(function*({ params, payload }) {
      return yield* runOf(params.id, yield* Store.act(signalRun, params.id, payload.generation, payload.kind))
    }),
    approvals: () => Effect.map(world, executionFixtures.execution.approvals),
    approval: Effect.fnUntraced(function*({ params }) {
      const approval = (yield* world).execution.approvals.find((candidate) => candidate.id === params.id)
      if (!approval) return yield* new Missing({})

      return approval
    }),
    approve: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(approveRun, params.id, payload.digest)

      const approval = yield* written(next.execution.approvals.find((item) => item.id === params.id))

      return yield* runOf(approval.run, next)
    }),
    reject: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(rejectRun, params.id, payload.digest)

      const approval = yield* written(next.execution.approvals.find((item) => item.id === params.id))

      return yield* runOf(approval.run, next)
    })
  }))
