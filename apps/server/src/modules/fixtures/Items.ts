/**
 * Fixture writes with durable replay protection.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Missing } from "@envoyos/sdk/Errors"
import { Context, Effect, Layer } from "effect"
import type { HttpServerRequest } from "effect/http"

import { runOnce } from "../../platform/http/Idempotency.ts"
import { authority } from "./Authority.ts"
import { alphaItems, betaItems } from "./Schema.ts"

const make = Effect.gen(function*() {
  const db = yield* Database

  const create = Effect.fn("FixtureItems.create")(function*(
    application: string,
    key: string,
    item: { readonly id: string; readonly message: string },
    request: HttpServerRequest.HttpServerRequest
  ) {
    const table = application === "alpha" ? alphaItems : application === "beta" ? betaItems : undefined
    if (!table) return yield* new Missing()

    return yield* runOnce(db, {
      authorize: (tx) => authority(tx, request, application, "create", item.id),
      application,
      operation: "POST /items",
      key,
      canonicalRequest: JSON.stringify([item.id, item.message]),
      resultId: item.id,
      write: (tx) => tx.insert(table).values(item)
    })
  })

  return { create }
})

/**
 * Service for committing an application record under its idempotency key.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Items extends Context.Service<Items, Effect.Success<typeof make>>()("@envoyos/server/fixtures/Items") {
  static readonly layer = Layer.effect(Items, make)
}
