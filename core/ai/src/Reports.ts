/**
 * Owner-only usage summaries and provider-neutral request inspection.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { deployment, type Principal } from "@envoyos/integrations/Authority"
import { and, desc, eq, gte, lte, sql } from "drizzle-orm"
import { Effect } from "effect"

import { reject } from "./Errors.ts"
import { requests } from "./Schema.ts"

/**
 * Aggregate settled charges separately from outstanding reservations in a time range.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const costs = Effect.fn("AI.costs")(function*(actor: Principal, from?: number, to?: number, app?: string) {
  const db = yield* Database
  const environment = yield* deployment

  if (from !== undefined && to !== undefined && from > to) return yield* reject("Invalid")

  const day = sql`(${requests.started} / 86400000) * 86400000`

  return yield* db.select({
    day: day.mapWith(Number),
    role: requests.role,
    cached: sql`coalesce(sum(${requests.cached}),0)`.mapWith(Number),
    app: requests.app,
    provider: requests.provider,
    model: requests.model,
    agent: requests.agent,
    requests: sql`count(*)`.mapWith(Number),
    cost: sql`coalesce(sum(${requests.cost}),0)`.mapWith(Number),
    outstanding: sql`coalesce(sum(${requests.reserved}) filter (where ${requests.cost} is null),0)`.mapWith(Number),
    input: sql`coalesce(sum(${requests.input}),0)`.mapWith(Number),
    output: sql`coalesce(sum(${requests.output}),0)`.mapWith(Number)
  }).from(requests).where(
    and(
      eq(requests.owner, actor.owner),
      eq(requests.environment, environment),
      app === undefined ? undefined : eq(requests.app, app),
      from === undefined ? undefined : gte(requests.started, from),
      to === undefined ? undefined : lte(requests.started, to)
    )
  )
    .groupBy(requests.app, requests.provider, requests.model, requests.agent, requests.role, day).orderBy(
      desc(day),
      desc(requests.app)
    )
})

/**
 * Find an attempt by its request ID without returning arguments or generated output.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inspect = Effect.fn("AI.inspect")(function*(actor: Principal, id: string) {
  const db = yield* Database
  const environment = yield* deployment

  const [row] = yield* db.select().from(requests).where(
    and(eq(requests.owner, actor.owner), eq(requests.environment, environment), eq(requests.id, id))
  )

  if (!row) return yield* reject("Invalid")

  return row
})
