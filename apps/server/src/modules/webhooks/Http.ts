/**
 * Public raw-byte ingestion and authenticated owner routes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { webhooks } from "@envoyos/api/Webhooks"
import { Database } from "@envoyos/database/Database"
import { type Call, denied } from "@envoyos/identity/Contract"
import * as Endpoints from "@envoyos/integrations/webhooks/Endpoints"
import { receive } from "@envoyos/integrations/webhooks/Incoming"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { acceptsBody } from "../../platform/http/Body.ts"
import { RequestId } from "../../platform/http/RequestId.ts"
import { context, session } from "../identity/BrowserSession.ts"
import { failure } from "../system/Access.ts"

/**
 * Verifies raw signatures before JSON parsing. Owner actions use session and CSRF proof.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const webhookRoutes = (apps: ReadonlyArray<string>) => {
  const owner = <A, E, R>(work: (call: Call) => Effect.Effect<A, E, R>) =>
    session(apps, "system", work).pipe(Effect.catch((error) => {
      if (!(error instanceof Endpoints.WebhookError)) return failure(error)

      const status = error.reason === "Invalid" ? 400 : error.reason === "Missing" ? 404 : 409

      return Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag: error.reason }, { status }))
    }))

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(webhooks),
    "webhooks",
    (handlers) =>
      handlers.handleRaw(
        "receive",
        Effect.fnUntraced(function*({ params, request }) {
          const { headers } = request

          if (headers.origin !== undefined || headers.cookie !== undefined || headers.authorization !== undefined) {
            return yield* denied
          }

          if (!(yield* acceptsBody(request))) {
            return HttpServerResponse.jsonUnsafe(
              { _tag: "PayloadTooLarge", requestId: yield* RequestId },
              { status: 413 }
            )
          }

          const db = yield* Database
          const body = new Uint8Array(yield* request.arrayBuffer)

          const accepted = yield* db.transaction((tx) => Effect.gen(function*() {
            const call = yield* context(tx, request, apps)

            return yield* receive(call, params.provider, params.id, {
              body,
              id: headers["webhook-id"] ?? "",
              timestamp: headers["webhook-timestamp"] ?? ""
            }, headers["webhook-signature"] ?? "")
          }))

          if (!accepted) return yield* denied

          return { accepted }
        }, Effect.catch(failure))
      ).handleAll({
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
