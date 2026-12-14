/**
 * App backends authenticate independently of the human session. Both bindings must match on every request.
 * @stability unstable
 * @since 0.0.1
 */
import { Exchange, Reply } from "@envoyos/api/Installed"
import { allowsLogin, decide, record, requireCredential, visible } from "@envoyos/applications/Registry"
import { Database } from "@envoyos/database/Database"
import { type Call, denied, Unauthorized } from "@envoyos/identity/Contract"
import { beginFlow, exchange, proof, resolve } from "@envoyos/identity/Sessions"
import { Effect, Schema } from "effect"
import * as ByteSize from "effect/ByteSize"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { storageOperation } from "../storage/Installed.ts"
import { project } from "../workspace/InstalledSearch.ts"
import { context } from "./BrowserSession.ts"

const authorize = Effect.fnUntraced(
  function*(call: Call, request: typeof Exchange.Type, secret: string, domain: string) {
    const client = yield* requireCredential(call, request.installation, secret)
    if (
      client.id !== request.installation || client.slug !== request.application ||
      client.origin !== request.origin || request.issuer !== "https://api." + domain
    ) return yield* denied

    const binding = { installation: client.id, application: client.slug, issuer: request.issuer, origin: client.origin }
    const key = "installed:" + client.id + ":" + client.revision
    const callback = client.origin + "/auth/callback"

    if (request._tag === "Begin") {
      const { state } = yield* beginFlow(call, key, callback, request.challenge)
      return { ...binding, _tag: request._tag, state, home: "https://" + domain }
    }

    if (request._tag === "Exchange") {
      const { token, actor } = yield* exchange(
        call,
        key,
        client.origin,
        callback,
        request.state,
        request.code,
        request.verifier
      )
      const current = { ...call, actor }
      if (!(yield* allowsLogin(current, client))) return yield* denied
      yield* record(current, client, "login", client.revision)
      return { ...binding, _tag: request._tag, token }
    }

    const session = yield* resolve(call, request.token, key, client.origin)
    if (!session) return yield* denied
    const current = { ...call, actor: session.actor }
    if (!(yield* allowsLogin(current, client))) return yield* denied
    if (request._tag === "Session") {
      return {
        ...binding,
        _tag: request._tag,
        actor: session.actor,
        csrf: proof(request.token, key),
        name: visible(client).name,
        ...(client.release.manifest.icon ? { icon: client.release.manifest.icon } : {}),
        revision: client.revision
      }
    }

    const { decision, reason, source } = yield* decide(current, client, {
      operation: request.operation,
      resource: request.resource
    })
    if (request._tag === "Data") {
      if (decision !== "allow") return { ...binding, _tag: request._tag, allowed: false, value: null }
      const value = request.operation === "search.index"
        ? yield* project(current, client, request.resource, request.payload)
        : request.operation.startsWith("storage.")
        ? yield* storageOperation(current, client, request.operation, request.resource, request.payload)
        : yield* denied
      return { ...binding, _tag: request._tag, allowed: true, value }
    }
    return { ...binding, _tag: request._tag, decision, reason, source }
  }
)

/**
 * Accept only authenticated backend POSTs on the configured issuer. No browser cookies or redirects.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const installedRoutes = (config: Pick<ServerConfig, "domain" | "suffix">) =>
  HttpRouter.add(
    "POST",
    "/installed/session",
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const domain = config.domain + config.suffix
      const secret = /^Bearer ([\w.-]{32,256})$/.exec(request.headers.authorization ?? "")?.[1]
      if (
        !secret || request.headers.host !== "api." + domain || request.headers.origin !== undefined ||
        request.headers.cookie !== undefined || request.headers["content-type"]?.split(";")[0] !== "application/json"
      ) return yield* denied

      const input = yield* request.json.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(2097152)),
        Effect.flatMap(Schema.decodeUnknownEffect(Exchange, { onExcessProperty: "error" })),
        Effect.catch(() => denied)
      )
      const db = yield* Database
      const result = yield* db.transaction((tx) => Effect.gen(function*() {
        const call = yield* context(tx, request, [])
        const response = yield* authorize(call, input, secret, domain)
        return yield* Schema.decodeUnknownEffect(Reply)(response)
      }))
      return HttpServerResponse.jsonUnsafe(result, { headers: { "cache-control": "no-store" } })
    }).pipe(
      Effect.catch((error) =>
        Effect.succeed(HttpServerResponse.empty({ status: error instanceof Unauthorized ? 401 : 503 }))
      )
    )
  )
