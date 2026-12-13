/**
 * Overlapping UTC spending limits and owner review of uncertain provider charges.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { context, deployment, type Principal } from "@envoyos/integrations/Authority"
import { send } from "@envoyos/notifications/Inbox"
import type * as AI from "@envoyos/protocol/AI"
import { and, desc, eq, gte, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { reject } from "./Errors.ts"
import { limits, requests } from "./Schema.ts"

/**
 * Optional server attribution. Untrusted application payloads cannot assign an agent.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Attribution {
  readonly pinnedProfile?: string
  readonly agent?: string
  readonly run?: string
  readonly workflow?: string
}

/**
 * UTC start of the spending window in milliseconds. Weeks start on Monday.
 *
 * @stability unstable
 * @category calculations
 * @since 0.0.1
 */
export const boundary = (period: typeof AI.budget.Type["period"], now: number) => {
  const day = new Date(now)

  day.setUTCHours(0, 0, 0, 0)

  if (period === "month") day.setUTCDate(1)
  if (period === "week") day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)

  return day.getTime()
}

/**
 * Serializes limit edits, reservations and owner reconciliation in one deployment.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const lock = Effect.fnUntraced(function*(tx: Transaction, principal: Principal) {
  const environment = yield* deployment
  const identity = "budget:" + environment + ":" + principal.owner

  yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${identity},0))`)

  return environment
})

/**
 * Adds or replaces the ceiling for this exact set of scope dimensions.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const configure = Effect.fn("AI.budget")(function*(principal: Principal, config: typeof AI.budget.Type) {
  if (!principal.fresh || config.app && !principal.apps.includes(config.app)) return yield* reject("Denied")

  const db = yield* Database
  const scope = [config.period, config.app, config.agent, config.provider]

  // Preserve existing keys when editing policies created before role budgets.
  const key = JSON.stringify(config.role || config.model ? [...scope, config.role, config.model] : scope)

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const environment = yield* lock(tx, principal)
    const [row] = yield* tx.insert(limits).values({ owner: principal.owner, environment, key, config })
      .onConflictDoUpdate({
        target: [limits.owner, limits.environment, limits.key],
        set: { config }
      }).returning()

    yield* audit(yield* context(tx, principal), "ai.budget", row.id)

    return row
  }))
})

/**
 * Delete only an owner policy from this deployment under the reservation lock.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const remove = Effect.fn("AI.removeBudget")(function*(principal: Principal, id: string) {
  if (!principal.fresh) return yield* reject("Denied")

  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const environment = yield* lock(tx, principal)
    const [removed] = yield* tx.delete(limits).where(
      and(eq(limits.id, id), eq(limits.owner, principal.owner), eq(limits.environment, environment))
    ).returning({ id: limits.id })

    if (!removed) return yield* reject("Conflict")

    yield* audit(yield* context(tx, principal), "ai.budget.remove", id)

    return removed
  }))
})

/**
 * Returns all owner policies for this deployment.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("AI.budgets")(function*(principal: Principal) {
  const db = yield* Database
  const environment = yield* deployment

  return yield* db.select().from(limits).where(
    and(eq(limits.owner, principal.owner), eq(limits.environment, environment))
  )
})

/**
 * Returns a bounded page of usage records without prompts or response payloads.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const usage = Effect.fn("AI.usage")(function*(principal: Principal) {
  const db = yield* Database
  const environment = yield* deployment

  return yield* db.select().from(requests).where(and(
    eq(requests.owner, principal.owner),
    eq(requests.environment, environment)
  )).orderBy(desc(requests.started), desc(requests.id)).limit(500)
})

/**
 * Checks all applicable limits while holding the caller's reservation lock.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const check = Effect.fnUntraced(function*(tx: Transaction, attempt: typeof requests.$inferInsert) {
  const { owner, environment, app, provider, agent, role, model, started, estimated, reserved } = attempt
  const policies = yield* tx.select().from(limits).where(
    and(eq(limits.owner, owner), eq(limits.environment, environment))
  )

  for (const { config, id } of policies) {
    if (
      config.role && config.role !== role || config.model && config.model !== model ||
      config.app && config.app !== app || config.agent && config.agent !== agent ||
      config.provider && config.provider !== provider
    ) continue

    if (config.paused) return yield* reject("Budget")

    const start = boundary(config.period, started)
    const [usage] = yield* tx.select({
      charged: sql<number>`coalesce(sum(${requests.cost}),0)`.mapWith(Number),
      spent: sql<number>`coalesce(sum(coalesce(${requests.cost},${requests.reserved})),0)`.mapWith(Number),
      count: sql<number>`count(*)`.mapWith(Number),
      tokens: sql<number>`coalesce(sum(coalesce(${requests.input}::bigint+${requests.output},${requests.estimated})),0)`
        .mapWith(Number)
    }).from(requests).where(and(
      eq(requests.owner, owner),
      eq(requests.environment, environment),
      gte(requests.started, start),
      config.role ? eq(requests.role, config.role) : undefined,
      config.model ? eq(requests.model, config.model) : undefined,
      config.agent ? eq(requests.agent, config.agent) : undefined,
      config.app ? eq(requests.app, config.app) : undefined,
      config.provider ? eq(requests.provider, config.provider) : undefined
    ))

    const exceeded = config.perRequest !== undefined && reserved > config.perRequest ||
      usage.spent + reserved > config.limit ||
      config.requests !== undefined && usage.count >= config.requests ||
      config.tokens !== undefined && usage.tokens + estimated > config.tokens

    if (exceeded && !config.notifyOnly) return yield* reject("Budget")

    const threshold = config.notifyAt ?? 100
    if (exceeded || config.notifyAt && config.limit > 0 && (usage.spent + reserved) * 100 >= config.limit * threshold) {
      const dollars = (micros: number) => "$" + (micros / 1_000_000).toFixed(6)
      const held = usage.spent + reserved - usage.charged

      yield* send(tx, owner, {
        app: config.app ?? "system",
        category: "budget",
        dedupe: "budget:" + id + ":" + start + (exceeded ? ":exceeded" : ""),
        urgency: "high",
        title: "AI spending threshold reached",
        summary: `${
          [config.app, config.agent, config.role, config.provider, config.model].filter(Boolean).join(" / ") ||
          "All applications"
        } · ${exceeded ? "Limit exceeded" : threshold + "% alert"}. ${dollars(usage.charged)} was charged and ${
          dollars(held)
        } reserved against the ${dollars(config.limit)} limit per ${config.period}. Reservations are not final charges.`
      })
    }
  }
})

/**
 * Resolve an ambiguous charge once. A stale in-flight row can be recovered after the maximum timeout.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reconcile = Effect.fn("AI.reconcile")(function*(principal: Principal, input: typeof AI.settlement.Type) {
  if (!principal.fresh) return yield* reject("Denied")

  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const environment = yield* lock(tx, principal)
    const now = yield* Clock.currentTimeMillis
    const [row] = yield* tx.select().from(requests).where(and(
      eq(requests.owner, principal.owner),
      eq(requests.environment, environment),
      eq(requests.id, input.id)
    )).for("update")

    if (!row) return yield* reject("Denied")

    if (row.cost === input.cost) return row
    if (row.cost !== null || row.state === "running" && row.started + 660000 > now) return yield* reject("Conflict")

    const [updated] = yield* tx.update(requests).set({ cost: input.cost, state: "reconciled", finished: now })
      .where(eq(requests.id, row.id)).returning()

    yield* audit(yield* context(tx, principal), "ai.reconcile", row.id)

    return updated
  }))
})
