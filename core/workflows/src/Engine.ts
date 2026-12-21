/**
 * Effect Workflow execution on private cluster runners.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import { RunId } from "@envoyos/sdk/Identifiers"
import { Effect, Layer, Schema } from "effect"
import { Workflow } from "effect/workflow"

import { cluster } from "./engine/Cluster.ts"
import { runnerAddress } from "./engine/EngineConfig.ts"

/**
 * A workflow attempt failed. The engine logged its cause, which never enters the engine database.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class WorkflowError extends Schema.TaggedError<WorkflowError>()("WorkflowError", {
  reason: Schema.Literal("ExecutionFailed")
}) {}

// Only opaque references enter the engine database. The worker resolves current access on every attempt.
const attempt = Workflow.make("workspace.attempt.v1", {
  payload: { run: RunId, generation: Schema.Int.check(Schema.isGreaterThan(0)) },
  error: WorkflowError,
  idempotencyKey: ({ run, generation }) => run + ":" + generation
})

/**
 * Persists a deterministic execution keyed only by run ID and generation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = (run: RunId, generation: number) => attempt.execute({ run, generation }, { discard: true })

/**
 * The worker operation supplied by the application runtime. The engine logs a failed attempt and fails it with
 * {@link WorkflowError}, so the error type stays visible to the runtime that supplies it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Execute<E> = (run: RunId, generation: number, runner: string) => Effect.Effect<void, E, Database>

const worker = <E>(execute: Execute<E>, runner: string) =>
  attempt.toLayer(({ run, generation }) =>
    execute(run, generation, runner).pipe(
      Effect.asVoid,
      Effect.withSpan("Workflows.execute", { attributes: { run, generation, runner } }),
      Effect.catchCause((cause) =>
        Effect.logError("Workflow dispatch failed", cause).pipe(
          Effect.annotateLogs({ run, generation, runner }),
          Effect.andThen(Effect.fail(new WorkflowError({ reason: "ExecutionFailed" })))
        )
      )
    )
  )

/**
 * Joins the workflow cluster for the selected process role and registers execution shards on worker runners. The
 * scheduler role brings its singletons through `extensions`, which receive the cluster's `Sharding`.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const engine = <ExecuteError, E = never, R = never>(
  role: "scheduler" | "worker" | "all",
  execute: Execute<ExecuteError>,
  extensions: Layer.Layer<never, E, R> = Layer.empty,
  workerPollMs = 1000
) =>
  Layer.unwrap(Effect.gen(function*() {
    const address = yield* runnerAddress
    const runner = address.host + ":" + address.port
    const groups = role === "all" ? ["default", "scheduler"] : [role === "worker" ? "default" : "scheduler"]

    return Layer.merge(extensions, role === "scheduler" ? Layer.empty : worker(execute, runner)).pipe(
      Layer.provideMerge(cluster(address, groups, workerPollMs)),
      Layer.tap(() => Effect.logInfo("Runner registered").pipe(Effect.annotateLogs({ runner, groups, role })))
    )
  }))
