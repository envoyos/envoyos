/**
 * Owner webhook management and the public raw-byte relay.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { webhookRelay, webhooks } from "@envoyos/api/Webhooks"
import { Database } from "@envoyos/database/Database"
import type { Call } from "@envoyos/identity/Contract"
import * as Endpoints from "@envoyos/integrations/webhooks/Endpoints"
import { receive } from "@envoyos/integrations/webhooks/Incoming"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { transact } from "../../platform/http/Call.ts"
import * as Failure from "../../platform/http/Failure.ts"
import { context } from "../identity/BrowserSession.ts"

/**
 * Mounts owner routes for signing keys, history and replays.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const webhookRoutes = (apps: ReadonlyArray<string>) => {
  const owner = <A, E, R>(work: (call: Call) => Effect.Effect<A, E, R>) =>
    transact(apps, work).pipe(Failure.declare(Failure.webhook))

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(webhooks),
    "webhooks",
    (handlers) =>
      handlers.handleAll({
        list: () => owner(Endpoints.list),
        create: ({ payload }) => owner((call) => Endpoints.create(call, payload)),
        configure: ({ params, payload }) => owner((call) => Endpoints.change(call, params.id, payload)),
        rotate: ({ params, payload }) => owner((call) => Endpoints.change(call, params.id, payload)),
        history: ({ params }) => owner((call) => Endpoints.history(call, params.id)),
        replay: ({ params, payload }) => owner((call) => Endpoints.replay(call, params.id, payload.action))
      })
  )

  return { group: webhooks, layer }
}

/**
 * Verifies the signature over the raw bytes before JSON parsing. `SignedRelay` already refused browser credentials
 * and bounded the body.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const webhookRelayRoutes = (apps: ReadonlyArray<string>) => {
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(webhookRelay),
    "webhookRelay",
    (handlers) =>
      handlers.handleRaw(
        "receive",
        Effect.fnUntraced(
          function*({ params, request }) {
            const { headers } = request
            const db = yield* Database
            const body = new Uint8Array(yield* request.arrayBuffer)

            const accepted = yield* db.transaction((tx) =>
              Effect.gen(function*() {
                const call = yield* context(tx, request, apps)

                return yield* receive(call, params.provider, params.id, {
                  body,
                  id: headers["webhook-id"] ?? "",
                  timestamp: headers["webhook-timestamp"] ?? ""
                }, headers["webhook-signature"] ?? "")
              })
            )

            // A signature that does not verify, like a sender whose account must reconnect, is a bad credential.
            if (!accepted) return yield* new Unauthorized()

            return { accepted }
          },
          Effect.catchTag("Reauthorize", () => Effect.fail(new Unauthorized())),
          Failure.declare((error) => Failure.tooLarge(error) ?? Failure.webhook(error))
        )
      )
  )

  return { group: webhookRelay, layer }
}
