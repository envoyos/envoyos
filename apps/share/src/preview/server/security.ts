/**
 * The share host's middleware over the world. `ShareGrant` resolves the share session from `x-share`, or from the
 * resource cookie a file or collection redemption set, and refuses a link that expired or was revoked with
 * `Unauthorized`, as the host does. The identity gate and `Public` admit every request: the page is same-origin.
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentGrant, IdentityGate, Public, ShareGrant } from "@envoyos/api/Security"
import * as Store from "@envoyos/preview/Store"
import { Unauthorized } from "@envoyos/sdk/Errors"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as SubscriptionRef from "effect/SubscriptionRef"

import { isOpen, type World } from "../world/share.ts"

const shareGrant = Layer.effect(
  ShareGrant,
  Effect.gen(function*() {
    const store = yield* Store.Store

    return (httpEffect) =>
      Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        const { world } = yield* SubscriptionRef.get(store.state)
        const { cookie, links } = world as World
        const token = request.headers["x-share"] ?? cookie
        const link = links.find((candidate) => candidate.session === token)
        const now = yield* Clock.currentTimeMillis

        if (!token || !link || !isOpen(link, now)) return yield* new Unauthorized({})

        return yield* Effect.provideService(httpEffect, CurrentGrant, {
          token: Redacted.make(token),
          id: link.id,
          app: "share",
          resourceType: link.kind === "note" ? "text" : link.kind,
          resourceId: link.target,
          version: "1",
          live: link.live,
          actions: link.actions,
          maxBytes: 1024 ** 4,
          maxFiles: 10_000
        })
      })
  })
)

/**
 * Every middleware the share API declares.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const security = Layer.mergeAll(
  shareGrant,
  Layer.succeed(IdentityGate, (httpEffect) => httpEffect),
  Layer.succeed(Public, (httpEffect) => httpEffect)
)
