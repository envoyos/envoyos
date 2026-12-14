/**
 * Invocation audit for first-party registrations on the shared transport.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Effect } from "effect"
import { McpServer } from "effect/ai"

import { Current, recheck } from "./Access.ts"
import { auditInvocation, unavailable } from "./Invocation.ts"

/**
 * Only registered tool names may enter the audit. Resource URIs can contain private identifiers.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export const auditNative = McpServer.middleware(Effect.gen(function*() {
  const db = yield* Database

  return (effect, { method, target }) => Effect.gen(function*() {
    if (method.endsWith("/list")) return yield* effect

    const client = yield* Current
    const check = recheck(client).pipe(Effect.provideService(Database, db), Effect.mapError(unavailable))

    return yield* auditInvocation(
      db,
      client,
      { operation: method === "tools/call" ? target : method },
      check.pipe(Effect.andThen(effect), Effect.tap(() => check)),
      () => "returned"
    )
  })
}))
