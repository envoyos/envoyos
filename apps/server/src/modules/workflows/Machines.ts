/**
 * Owner machine controls and bearer-only updates from paired workers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { machines as owner, machineWorker } from "@envoyos/api/Machines"
import { CurrentMachine } from "@envoyos/api/Security"
import { Database } from "@envoyos/database/Database"
import * as Machines from "@envoyos/workflows/Machines"
import { Effect, Redacted } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { context, transact } from "../../platform/http/Request.ts"
import * as WorkflowsFailure from "./Failure.ts"

/**
 * Mounts owner controls for paired machines.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const machineRoutes = (apps: ReadonlyArray<string>) => {
  const run = <A, E, R>(work: Effect.Effect<A, E, R>) =>
    transact(apps, work).pipe(Failure.declare(WorkflowsFailure.job))

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(owner), "machines", (h) =>
    h.handleAll({
      list: ({ query }) => run(Machines.list(undefined, query.app)),
      inspect: ({ params }) => run(Machines.inspect(params.id)),
      configure: ({ params, payload }) => run(Machines.configure(params.id, payload.capabilities, payload.capacity)),
      drain: ({ params, payload }) => run(Machines.drain(params.id, payload.draining)),
      revoke: ({ params }) => run(Machines.revoke(params.id))
    }))

  return { group: owner, layer }
}

/**
 * Accepts updates from paired workers. `WorkerBearer` checked the transport, and each operation authenticates the
 * device inside its own transaction, which locks the device row.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const machineWorkerRoutes = (apps: ReadonlyArray<string>) => {
  const worker = Effect.fnUntraced(function*<A, E, R>(work: (token: string) => Effect.Effect<A, E, R>) {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest
    const { token } = yield* CurrentMachine

    return yield* db.transaction((tx) =>
      Effect.flatMap(context(tx, request, apps), (inRequest) => inRequest(work(Redacted.value(token))))
    )
  }, Failure.declare(WorkflowsFailure.job))

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(machineWorker), "machineWorker", (h) =>
    h.handleAll({
      status: () => worker(Machines.status),
      heartbeat: ({ payload }) => worker((token) => Machines.heartbeat(token, payload.capacity)),
      claim: () => worker(Machines.claim),
      progress: ({ payload }) => worker((token) => Machines.progress(token, payload)),
      complete: ({ payload }) => worker((token) => Machines.complete(token, payload)),
      fail: ({ payload }) => worker((token) => Machines.fail(token, payload))
    }))

  return { group: machineWorker, layer }
}
