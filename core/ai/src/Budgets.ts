/**
 * Overlapping UTC spending limits and owner review of uncertain provider charges.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { authority, deployment, type Principal } from "@envoyos/integrations/Authority"
import { assess, calendar } from "@envoyos/limits/Policy"
import { send } from "@envoyos/notifications/Inbox"
import type * as Budgets from "@envoyos/protocol/ai/Budgets"
import { Missing } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { record } from "./budgets/Usage.ts"
import { AIError, reject } from "./Errors.ts"
import { limits, requestRecord, requests, usageDays } from "./Schema.ts"

/**
 * Optional server attribution. Untrusted application payloads cannot assign an agent.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Attribution {
  readonly evaluation?: boolean
  readonly requireRole?: boolean
  readonly pinnedProfile?: string
  readonly agent?: string
  readonly run?: string
  readonly workflow?: string
}

/**
 * Optional policy filters shared by admission and spend reporting. Missing fields match every request.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const budgetDimensions = ["app", "agent", "provider", "role", "model"] as const

/**
 * UTC start of the spending window in milliseconds. Weeks start on Monday.
 *
 * @stability unstable
 * @category calculations
 * @since 0.0.1
 */
export const boundary = (period: typeof Budgets.Budget.Type["period"], now: number) => calendar(period, now).start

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
export const configure = Effect.fn("AI.budget")(function*(principal: Principal, config: typeof Budgets.Budget.Type) {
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

    yield* authority(tx, principal, yield* Clock.currentTimeMillis)(audit("ai.budget", row.id))

    return {
      id: row.id,
      key: row.key,
      config: row.config,
      usage: yield* balance(tx, row, yield* Clock.currentTimeMillis, 0)
    }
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

    yield* authority(tx, principal, yield* Clock.currentTimeMillis)(audit("ai.budget.remove", id))

    return removed
  }))
})

const balance = Effect.fnUntraced(function*(
  tx: Transaction,
  { owner, environment, id, config }: typeof limits.$inferSelect,
  now: number,
  requested: number
) {
  const { start, resetsAt } = calendar(config.period, now)
  const [totals] = yield* tx.select({
    settled: sql<number>`coalesce(sum(${usageDays.settled}),0)`.mapWith(Number),
    held: sql<number>`coalesce(sum(${usageDays.held}),0)`.mapWith(Number),
    requests: sql<number>`coalesce(sum(${usageDays.requests}),0)`.mapWith(Number),
    tokens: sql<number>`coalesce(sum(${usageDays.tokens}),0)`.mapWith(Number)
  }).from(usageDays).where(and(
    eq(usageDays.owner, owner),
    eq(usageDays.environment, environment),
    gte(usageDays.day, start),
    ...budgetDimensions.map((field) => config[field] === undefined ? undefined : eq(usageDays[field], config[field]))
  ))

  // Open reservations stay few, so the partial index `requests_unsettled` keeps this count small.
  const [open] = yield* tx.select({ unresolved: sql<number>`count(*)`.mapWith(Number) }).from(requests).where(and(
    eq(requests.owner, owner),
    eq(requests.environment, environment),
    isNull(requests.cost),
    gte(requests.started, start),
    sql`(${requests.state} <> 'running' or ${requests.started} <= ${now - 660000})`,
    ...budgetDimensions.map((field) => config[field] === undefined ? undefined : eq(requests[field], config[field]))
  ))

  const amounts = assess({
    scope: id,
    unit: "microdollars",
    enforcement: config.notifyOnly ? "observed" : "enforced",
    limit: config.limit,
    notifyAt: config.notifyAt ?? 100,
    settled: totals.settled,
    held: totals.held,
    unresolved: open.unresolved,
    resetsAt
  }, requested)

  return { ...amounts, start, resetsAt, requests: totals.requests, tokens: totals.tokens }
})

/**
 * Report an exhausted owner or app window without reserving a request or sending alerts.
 * Dispatch rechecks the exact quote and the live counters under the owner lock.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const availability = Effect.fnUntraced(function*(
  tx: Transaction,
  owner: OwnerId,
  environment: typeof limits.$inferSelect["environment"],
  now: number,
  target: Pick<typeof requests.$inferInsert, "app" | "role" | "provider" | "model">
) {
  const policies = yield* tx.select().from(limits).where(
    and(eq(limits.owner, owner), eq(limits.environment, environment))
  )
  const scope = { ...target, agent: undefined }
  for (const policy of policies) {
    const { config } = policy
    if (budgetDimensions.some((field) => config[field] !== undefined && config[field] !== scope[field])) continue
    if (config.paused) return "Disabled" as const
    if (config.notifyOnly) continue

    const usage = yield* balance(tx, policy, now, 0)
    if (
      usage.remaining === 0 || config.requests !== undefined && usage.requests >= config.requests ||
      config.tokens !== undefined && usage.tokens >= config.tokens
    ) return "QuotaExceeded" as const
  }
  return "Available" as const
})

/**
 * Return complete window totals, including reservations older than the latest page of requests.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("AI.budgets")(function*(principal: Principal) {
  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const policies = yield* tx.select().from(limits).where(
      and(eq(limits.owner, principal.owner), eq(limits.environment, environment))
    )

    return yield* Effect.forEach(
      policies,
      Effect.fnUntraced(function*(policy) {
        return { id: policy.id, key: policy.key, config: policy.config, usage: yield* balance(tx, policy, now, 0) }
      })
    )
  }))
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

  return yield* db.select(requestRecord).from(requests).where(and(
    eq(requests.owner, principal.owner),
    eq(requests.environment, environment)
  )).orderBy(desc(requests.started), desc(requests.id)).limit(500)
})

const labels = {
  paused: "paused",
  perRequest: "per-request",
  spend: "spending",
  requests: "request count",
  tokens: "token"
} as const

/**
 * Checks all applicable limits while holding the caller's reservation lock. A denial still writes its inbox alerts,
 * so the caller must commit the transaction when this fails with `Budget`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const check = Effect.fnUntraced(
  function*(tx: Transaction, attempt: typeof requests.$inferInsert, requireLimit = false) {
    const { owner, environment, started, estimated, reserved } = attempt
    const policies = yield* tx.select().from(limits).where(
      and(eq(limits.owner, owner), eq(limits.environment, environment))
    )

    let enforced = false
    const alerts: Array<Parameters<typeof send>[2]> = []

    for (const policy of policies) {
      const { id, config } = policy

      if (budgetDimensions.some((field) => config[field] !== undefined && config[field] !== attempt[field])) continue

      if (!config.notifyOnly) enforced = true
      const usage = yield* balance(tx, policy, started, reserved)
      const constraint = config.paused ?
        "paused"
        : config.perRequest !== undefined && reserved > config.perRequest ?
        "perRequest"
        : usage.exceeded ?
        "spend"
        : config.requests !== undefined && usage.requests >= config.requests ?
        "requests"
        : config.tokens !== undefined && usage.tokens + estimated > config.tokens ?
        "tokens"
        : undefined

      const blocked = constraint !== undefined && (config.paused || usage.enforcement === "enforced")
      const threshold = config.notifyAt ?? 100

      // Pausing is the owner's own decision, so it raises no alert.
      if (!config.paused && (constraint || config.notifyAt && usage.warning)) {
        const dollars = (micros: number) => "$" + (micros / 1_000_000).toFixed(6)
        const held = usage.held + (blocked ? 0 : reserved)
        const status = blocked ?
          `Requests are blocked by the ${labels[constraint]} limit` :
          constraint ?
          "Limit exceeded" :
          threshold + "% alert"

        alerts.push({
          app: config.app ?? "system",
          platform: true,
          category: "budget",
          dedupe: "budget:" + id + ":" + usage.start + (constraint ? ":exceeded" : ""),
          urgency: "high",
          title: "AI spending threshold reached",
          summary: `${
            [config.app, config.agent, config.role, config.provider, config.model].filter(Boolean).join(" / ") ||
            "All applications"
          }. ${status}. ${dollars(usage.settled)} was charged and ${dollars(held)} reserved against the ${
            dollars(config.limit)
          } limit per ${config.period}. Reservations are not final charges.`
        })
      }

      if (blocked) {
        // The caller commits this transaction after a denial, so the owner learns why work stopped.
        for (const alert of alerts) yield* send(tx, owner, alert)

        return yield* new AIError({
          reason: "Budget",
          constraint: { id, kind: constraint, period: config.period, resetsAt: usage.resetsAt }
        })
      }
    }

    if (requireLimit && !enforced) return yield* reject("Budget")
    for (const alert of alerts) yield* send(tx, owner, alert)
  }
)

/**
 * Resolve an ambiguous charge once. A stale in-flight row can be recovered after the maximum timeout.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reconcile = Effect.fn("AI.reconcile")(
  function*(principal: Principal, input: typeof Budgets.Settlement.Type) {
    if (!principal.fresh) return yield* reject("Denied")

    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const environment = yield* lock(tx, principal)
      const now = yield* Clock.currentTimeMillis
      const [row] = yield* tx.select(requestRecord).from(requests).where(and(
        eq(requests.owner, principal.owner),
        eq(requests.environment, environment),
        eq(requests.id, input.id)
      )).for("update")

      if (!row) return yield* new Missing()

      if (row.cost === input.cost) return row
      if (row.cost !== null || row.state === "running" && row.started + 660000 > now) return yield* reject("Conflict")

      const [updated] = yield* tx.update(requests).set({ cost: input.cost, state: "reconciled", finished: now })
        .where(eq(requests.id, row.id)).returning(requestRecord)
      const scope = { owner: principal.owner, environment }

      yield* record(tx, { ...scope, ...row }, { ...scope, ...updated })

      yield* authority(tx, principal, yield* Clock.currentTimeMillis)(audit("ai.reconcile", row.id))

      return updated
    }))
  }
)
