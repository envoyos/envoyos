/**
 * Invocation audit for first-party registrations on the shared transport.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { eq } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { McpSchema, McpServer } from "effect/ai"

import { Current, recheck } from "./Access.ts"
import { invocations } from "./Schema.ts"

const invalid = new McpSchema.InvalidParams({ message: "Operation unavailable" })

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
    const check = recheck(client).pipe(Effect.provideService(Database, db), Effect.mapError(() => invalid))
    const [audit] = yield* db.insert(invocations).values({
      client: client.id,
      trace: client.principal.trace,
      started: yield* Clock.currentTimeMillis,
      state: "started",
      operation: method === "tools/call" ? target : method
    }).returning({ id: invocations.id }).pipe(Effect.mapError(() => invalid))

    const complete = (state: string) =>
      db.update(invocations).set({ state })
        .where(eq(invocations.id, audit.id)).pipe(Effect.mapError(() => invalid))

    const result = yield* check.pipe(
      Effect.andThen(effect),
      Effect.tap(() => check),
      Effect.onInterrupt(() => complete("cancelled").pipe(Effect.orDie)),
      Effect.tapError(() => complete("denied"))
    )

    yield* complete("returned")

    return result
  })
}))
