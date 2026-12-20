/**
 * The scheduler advances one recoverable model or tool step per lease.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { AIError } from "@envoyos/ai/Errors"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { type Polling, repeatPoll } from "@envoyos/database/Polling"
import { attemptSpan } from "@envoyos/database/TraceContext"
import { deployment, type IntegrationError, type Principal } from "@envoyos/integrations/Authority"
import { AgentRunId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNotNull } from "drizzle-orm"
import { type Cause, Clock, Effect, Layer, Schema } from "effect"
import { Singleton } from "effect/cluster"
import { Workflow } from "effect/workflow"

import { claim, commit, join, load, renew } from "./execution/Queue.ts"
import { dispatch, expire } from "./execution/Triggers.ts"
import { turn } from "./execution/Turn.ts"
import { type Run, runs } from "./Schema.ts"
import { invoke } from "./Tools.ts"

/** Another generation took the run while this worker held a step. */
class LeaseLost extends Schema.TaggedError<LeaseLost>()("LeaseLost", {}) {}

const advance = Effect.fn("Agents.advance")(function*(principal: Principal, row: Run) {
  const { definition, state } = yield* load(principal, row)
  const { pending, ...rest } = state

  if (!pending) {
    const { kind, ...result } = yield* turn(principal, row, definition, state)

    return yield* commit(principal, row, kind, result)
  }

  const { receipt, data, next, replayed } = yield* invoke(principal, row.app, row.grants, pending, "agent")
  const reference = receipt.id
  const operation = pending.operation

  if (["pending", "unknown", "running"].includes(receipt.state)) {
    return yield* commit(principal, row, "approval", {
      reference,
      operation,
      meta: { status: "waiting_approval", receipt: reference }
    })
  }

  if (receipt.state !== "completed") {
    return yield* commit(principal, row, "tool", {
      reference,
      operation,
      meta: { status: "failed", receipt: reference, reason: receipt.reason ?? receipt.state }
    })
  }

  // An earlier generation completed this call and stopped before recording it. Results stay out of history and
  // the call may have been a write, so the step fails instead of replaying it or feeding the model an empty result.
  if (replayed) {
    return yield* commit(principal, row, "tool", {
      reference,
      operation,
      meta: { status: "failed", receipt: reference, reason: "ResultLost" }
    })
  }

  const result = JSON.stringify({ operation, reference, data, next })
  const observation = Buffer.byteLength(result) > 65536
    ? JSON.stringify({ operation, reference, truncated: true })
    : result

  yield* commit(principal, row, "tool", {
    reference,
    operation,
    meta: { status: "queued", receipt: null },
    state: { ...rest, observations: [...rest.observations, observation] }
  })
})

const attempt = Workflow.make("workspace.agent.step.v1", {
  payload: { run: AgentRunId, generation: Schema.Int.check(Schema.isGreaterThan(0)) },
  error: Schema.Literal("AgentStepFailed"),
  idempotencyKey: ({ run, generation }) => run + ":" + generation
})

const eligible = Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
  const db = yield* Database
  const active = yield* db.select({ id: installations.id, grants: installations.grants }).from(installations)
    .where(
      and(eq(installations.status, "active"), isNotNull(installations.credential), eq(installations.healthy, true))
    )

  return [
    ...apps,
    ...active.filter(({ grants }) => grants.includes("agents.run") && grants.includes("intelligence.use"))
      .map(({ id }) => id)
  ]
})

const execute = Effect.fn("Agents.execute")(function*(apps: ReadonlyArray<string>, id: AgentRunId, generation: number) {
  const db = yield* Database
  const environment = yield* deployment

  const [row] = yield* db.select().from(runs).where(and(
    eq(runs.id, id),
    eq(runs.generation, generation),
    eq(runs.status, "running"),
    eq(runs.environment, environment)
  ))

  if (!row) return

  const principal = { owner: row.owner, apps: yield* eligible(apps), fresh: false, trace: row.id }
  const remaining = row.deadline - (yield* Clock.currentTimeMillis)

  if (remaining <= 0) return

  // A turn may outlast one lease. Renew it until the step ends, and stop as soon as another generation owns the run.
  const heartbeat = Effect.gen(function*() {
    if (!(yield* renew(row))) return yield* new LeaseLost()
  }).pipe(Effect.delay("30 seconds"), Effect.forever)

  const failed = (error: AIError | IntegrationError | Cause.TimeoutError) =>
    commit(principal, row, "failure", {
      meta: { status: "failed", reason: "reason" in error ? error.reason : error._tag }
    })

  // Only domain failures end the run. Infrastructure errors reach the worker, and a later claim re-admits the step.
  yield* advance(principal, row).pipe(
    Effect.timeout(remaining),
    Effect.raceFirst(heartbeat),
    attemptSpan("Agents.attempt", row.originatingSpan, row.app, generation, { runId: row.id }),
    Effect.catchTags({
      AIError: failed,
      IntegrationError: failed,
      TimeoutError: failed,
      LeaseLost: () => Effect.void
    })
  )
})

/**
 * Workers load the current app state locally. Only run ID and generation enter cluster storage.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const worker = (apps: ReadonlyArray<string>) =>
  attempt.toLayer(({ run, generation }) =>
    execute(apps, run, generation).pipe(
      Effect.catchCause((cause) =>
        Effect.logError("Agent step failed", cause).pipe(
          Effect.annotateLogs({ run, generation }),
          Effect.andThen(Effect.fail("AgentStepFailed" as const))
        )
      )
    )
  )

/**
 * Claim a batch of ready leases and dispatch each generation to its workflow shard.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = Effect.fn("Agents.tick")(function*(apps: ReadonlyArray<string>, discard = false, batchSize = 4) {
  yield* expire
  const current = yield* eligible(apps)
  yield* dispatch(current)
  yield* join(current)

  const rows = yield* claim(batchSize)

  yield* Effect.forEach(rows, (row) => attempt.execute({ run: row.id, generation: row.generation }, { discard }), {
    concurrency: batchSize,
    discard: true
  })

  return rows.length > 0
})

/**
 * Use the existing workflow cluster and runner roles for agent scheduling and execution.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const agents = (
  role: "all" | "scheduler" | "worker",
  apps: ReadonlyArray<string>,
  { schedulerPollMs, agentDispatchBatchSize } = { schedulerPollMs: 1000, agentDispatchBatchSize: 4 },
  polling?: Polling
) => {
  const scheduler = Singleton.make(
    "workspace.agents",
    repeatPoll(
      tick(apps, true, agentDispatchBatchSize).pipe(
        Effect.catchCause((cause) => Effect.logError("Agent scheduler pass failed", cause))
      ),
      schedulerPollMs,
      polling
    ),
    { shardGroup: "scheduler" }
  )

  return Layer.merge(role === "worker" ? Layer.empty : scheduler, role === "scheduler" ? Layer.empty : worker(apps))
}
