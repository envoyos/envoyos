/**
 * Owner machine controls and bearer-only updates from paired workers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { machines as owner, machineWorker } from "@envoyos/api/Machines"
import { CurrentMachine } from "@envoyos/api/Security"
import { Database } from "@envoyos/database/Database"
import type { Call } from "@envoyos/identity/Contract"
import * as Machines from "@envoyos/workflows/Machines"
import { Effect, Redacted } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { transact } from "../../platform/http/Call.ts"
import * as Failure from "../../platform/http/Failure.ts"
import { context } from "../identity/BrowserSession.ts"

/**
 * Mounts owner controls for paired machines.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const machineRoutes = (apps: ReadonlyArray<string>) => {
  const run = <A, E, R>(work: (call: Call) => Effect.Effect<A, E, R>) =>
    transact(apps, work).pipe(Failure.declare(Failure.job))

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(owner), "machines", (h) =>
    h.handleAll({
      list: () => run((call) => Machines.list(call)),
      inspect: ({ params }) => run((call) => Machines.inspect(call, params.id)),
      configure: ({ params, payload }) =>
        run((call) => Machines.configure(call, params.id, payload.capabilities, payload.capacity)),
      drain: ({ params, payload }) => run((call) => Machines.drain(call, params.id, payload.draining)),
      revoke: ({ params }) => run((call) => Machines.revoke(call, params.id))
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
  const worker = Effect.fnUntraced(function*<A, E, R>(work: (call: Call, token: string) => Effect.Effect<A, E, R>) {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest
    const { token } = yield* CurrentMachine

    return yield* db.transaction((tx) =>
      Effect.flatMap(context(tx, request, apps), (call) => work(call, Redacted.value(token)))
    )
  }, Failure.declare(Failure.job))

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(machineWorker), "machineWorker", (h) =>
    h.handleAll({
      status: () => worker(Machines.status),
      heartbeat: ({ payload }) => worker((call, token) => Machines.heartbeat(call, token, payload.capacity)),
      claim: () => worker(Machines.claim),
      progress: ({ payload }) => worker((call, token) => Machines.progress(call, token, payload)),
      complete: ({ payload }) => worker((call, token) => Machines.complete(call, token, payload)),
      fail: ({ payload }) => worker((call, token) => Machines.fail(call, token, payload))
    }))

  return { group: machineWorker, layer }
}
