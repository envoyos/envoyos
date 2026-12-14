/**
 * Effect Workflow execution on private cluster runners.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import { type Polling, repeatPoll } from "@envoyos/database/Polling"
import { Effect, Layer, Schema } from "effect"
import { Singleton } from "effect/cluster"
import { Workflow, type WorkflowEngine } from "effect/workflow"

import { cluster, runnerAddress } from "./engine/Cluster.ts"

// Only opaque references enter the engine database. The worker resolves current access on every attempt.
const attempt = Workflow.make("workspace.attempt.v1", {
  payload: { run: Schema.String.check(Schema.isUUID()), generation: Schema.Int.check(Schema.isGreaterThan(0)) },
  error: Schema.Literal("ExecutionFailed"),
  idempotencyKey: ({ run, generation }) => run + ":" + generation
})

/**
 * Persists a deterministic execution keyed only by run ID and generation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = (run: string, generation: number) => attempt.execute({ run, generation }, { discard: true })

/**
 * Scheduler and worker operations supplied by the application runtime.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Operations {
  readonly tick: Effect.Effect<unknown, unknown, Database | WorkflowEngine.WorkflowEngine>
  readonly execute: (run: string, generation: number, runner: string) => Effect.Effect<unknown, unknown, Database>
}

const scheduler = (tick: Operations["tick"], interval: number, polling?: Polling) =>
  Singleton.make(
    "workspace.scheduler",
    repeatPoll(
      tick.pipe(
        Effect.withSpan("Workflows.tick"),
        Effect.catchCause(() => Effect.logError("Scheduler pass failed. Retrying on the next pass."))
      ),
      interval,
      polling
    ),
    { shardGroup: "scheduler" }
  )

const worker = (execute: Operations["execute"], runner: string) =>
  attempt.toLayer(({ run, generation }) =>
    execute(run, generation, runner).pipe(
      Effect.asVoid,
      Effect.withSpan("Workflows.execute", { attributes: { run, generation, runner } }),
      Effect.catchCause(() =>
        Effect.logError("Workflow dispatch failed").pipe(
          Effect.annotateLogs({ run, generation, runner }),
          Effect.andThen(Effect.fail("ExecutionFailed" as const))
        )
      )
    )
  )

/**
 * Registers the scheduler singleton and execution shards for the selected process role.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const engine = <E = never, R = never>(
  role: "scheduler" | "worker" | "all",
  operations: Operations,
  extensions: Layer.Layer<never, E, R> = Layer.empty,
  { schedulerPollMs, workerPollMs } = { schedulerPollMs: 1000, workerPollMs: 1000 },
  polling?: Polling
) =>
  Layer.unwrap(Effect.gen(function*() {
    const address = yield* runnerAddress
    const runner = address.host + ":" + address.port
    const groups = role === "all" ? ["default", "scheduler"] : [role === "worker" ? "default" : "scheduler"]

    return Layer.mergeAll(
      extensions,
      role === "worker" ? Layer.empty : scheduler(operations.tick, schedulerPollMs, polling),
      role === "scheduler" ? Layer.empty : worker(operations.execute, runner)
    ).pipe(
      Layer.provideMerge(cluster(address, groups, workerPollMs)),
      Layer.tap(() => Effect.logInfo("Runner registered").pipe(Effect.annotateLogs({ runner, groups, role })))
    )
  }))
