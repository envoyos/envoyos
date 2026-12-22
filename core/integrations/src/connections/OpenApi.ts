/**
 * Imported OpenAPI connections: route selection and the dedicated credential's authorization.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { importApi } from "@envoyos/protocol/OpenApi"
import { selectRoutes } from "@envoyos/protocol/OpenApiRoutes"
import { Effect, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { fresh, type Principal, reject } from "../Authority.ts"
import * as ApiAuthorization from "../providers/ApiAuthorization.ts"
import { save } from "./Save.ts"

/**
 * Imports only selected operations and seals one dedicated credential for this host.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const importOpenApi = Effect.fn("Accounts.importOpenApi")(
  function*(principal: Principal, input: typeof importApi.Type) {
    yield* fresh(principal)
    const { origin, routes } = yield* Effect.fromResult(selectRoutes(input)).pipe(
      Effect.mapError(() => reject("Invalid"))
    )
    const saved = yield* save(principal, {
      provider: "openapi",
      origin,
      routes,
      label: input.label,
      expires: null,
      scopes: [],
      token: { access: input.key ? Redacted.value(input.key) : randomUUID() }
    })
    return { id: saved.id }
  }
)

/**
 * Completes the OAuth flow of an imported API and saves its connection, replacing the one the flow reconnects.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const finishImport = Effect.fn("Accounts.finishImport")(
  function*(...args: Parameters<typeof ApiAuthorization.finish>) {
    const { principal, account, flow } = yield* ApiAuthorization.finish(...args)
    return yield* save(principal, account, flow.reconnect, flow.revision)
  }
)
