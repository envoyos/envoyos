/**
 * Separate browser and paired-device authorization for execution.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { machines as group } from "@envoyos/api/Machines"
import { Database } from "@envoyos/database/Database"
import { type Call, denied } from "@envoyos/identity/Contract"
import * as Machines from "@envoyos/workflows/Machines"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { context, session } from "../identity/BrowserSession.ts"

import { failure } from "../system/Access.ts"

/**
 * Mounts owner controls and accepts bearer-only updates from paired workers.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const machines = (apps: ReadonlyArray<string>) => {
  const owner = <A, E, R>(work: (call: Call) => Effect.Effect<A, E, R>) =>
    session(apps, "system", work).pipe(Effect.catch(failure))

  const worker = Effect.fnUntraced(function*<A, E, R>(work: (call: Call, token: string) => Effect.Effect<A, E, R>) {
    const request = yield* HttpServerRequest.HttpServerRequest
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.authorization ?? "")?.[1]
    if (!token || request.headers.origin !== undefined || request.headers.cookie !== undefined) return yield* denied

    const db = yield* Database
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const call = yield* context(tx, request, apps)
      return yield* work(call, token)
    }))
  }, Effect.catch(failure))

  const layer = HttpApiBuilder.group(HttpApi.make("envoyos").add(group), "machines", (h) => h.handleAll({
    list: () => owner((call) => Machines.list(call)),
    inspect: ({ params }) => owner((call) => Machines.list(call, params.id).pipe(Effect.map((rows) => rows[0]))),
    configure: ({ params, payload }) =>
      owner((call) => Machines.configure(call, params.id, payload.capabilities, payload.capacity)),
    drain: ({ params, payload }) => owner((call) => Machines.drain(call, params.id, payload.draining)),
    revoke: ({ params }) => owner((call) => Machines.revoke(call, params.id)),
    status: () => worker(Machines.status),
    heartbeat: ({ payload }) => worker((call, token) => Machines.heartbeat(call, token, payload.capacity)),
    claim: () => worker(Machines.claim),
    progress: ({ payload }) => worker((call, token) => Machines.progress(call, token, payload)),
    complete: ({ payload }) => worker((call, token) => Machines.complete(call, token, payload)),
    fail: ({ payload }) => worker((call, token) => Machines.fail(call, token, payload))
  }))
  return { group, layer }
}
