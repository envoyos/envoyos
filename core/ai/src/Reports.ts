/**
 * Owner-only usage summaries and provider-neutral request inspection.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { deployment, type Principal } from "@envoyos/integrations/Authority"
import { Missing } from "@envoyos/sdk/Errors"
import { and, desc, eq, gte, lte, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { boundary } from "./Budgets.ts"
import { reject } from "./Errors.ts"
import { limits, requestRecord, requests } from "./Schema.ts"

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
 * Count outcomes over every request in a time range, not only the newest page the request list returns. Latency
 * covers finished requests that were never reconciled by hand, whose finish time is the owner's review.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const summary = Effect.fn("AI.summary")(function*(actor: Principal, from?: number, to?: number) {
  const db = yield* Database
  const environment = yield* deployment

  if (from !== undefined && to !== undefined && from > to) return yield* reject("Invalid")

  const [row] = yield* db.select({
    requests: sql`count(*)`.mapWith(Number),
    failed: sql`count(*) filter (where ${requests.state} = 'failed')`.mapWith(Number),
    unresolved: sql`count(*) filter (where ${requests.state} = 'unresolved')`.mapWith(Number),
    p95: sql`percentile_disc(0.95) within group (order by ${requests.finished} - ${requests.started})
      filter (where ${requests.finished} is not null and ${requests.state} <> 'reconciled')`
  }).from(requests).where(
    and(
      eq(requests.owner, actor.owner),
      eq(requests.environment, environment),
      from === undefined ? undefined : gte(requests.started, from),
      to === undefined ? undefined : lte(requests.started, to)
    )
  )

  const total = row?.requests ?? 0

  return {
    requests: total,
    failureRate: total ? (row?.failed ?? 0) / total : null,
    p95: row?.p95 === null || row?.p95 === undefined ? null : Number(row.p95),
    unresolved: row?.unresolved ?? 0
  }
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

  const [row] = yield* db.select(requestRecord).from(requests).where(
    and(eq(requests.owner, actor.owner), eq(requests.environment, environment), eq(requests.id, id))
  )

  if (!row) return yield* new Missing()

  return row
})

/**
 * Report only this installation's UTC budget windows and one authorized role's history.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const usage = Effect.fn("AI.usage")(function*(actor: Principal, app: string, role: string, days: number) {
  if (!actor.apps.includes(app)) return yield* reject("Denied")

  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis
  const start = boundary("day", now) - (days - 1) * 86_400_000
  const rows = yield* costs(actor, Math.min(start, boundary("month", now)), now, app)
  const policies = yield* db.select({ config: limits.config }).from(limits).where(and(
    eq(limits.owner, actor.owner),
    eq(limits.environment, environment),
    sql`${limits.config}->>'app' = ${app}`
  ))

  const window = (period: "day" | "month") => {
    const from = boundary(period, now)
    const policy = policies.find(({ config }) =>
      config.period === period && !config.role && !config.model &&
      !config.provider && !config.agent && (!config.notifyOnly || config.paused)
    )?.config

    return {
      spentMicros: rows.reduce((sum, row) => sum + (row.day >= from ? row.cost : 0), 0),
      capMicros: policy?.limit ?? null,
      paused: policy?.paused ?? false
    }
  }

  return {
    day: window("day"),
    month: window("month"),
    history: rows.filter((row) => row.role === role && row.day >= start).map((row) => ({
      day: new Date(row.day).toISOString().slice(0, 10),
      model: row.model,
      calls: row.requests,
      costMicros: row.cost
    }))
  }
})
