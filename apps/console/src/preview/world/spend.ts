/**
 * The spend part of the intelligence slice: budget policies, daily cost rows and AI request records, and the rule
 * that turns them into a budget's status. Rows come from each scenario's workloads, so usage, budgets and requests
 * agree.
 * @stability unstable
 * @since 0.0.1
 */
import type { budget as Budget } from "@envoyos/protocol/ai/Budgets"
import type { BudgetStatus, CostRow, RequestRecord } from "@envoyos/protocol/AIBudgets"

import type { Cast } from "../cast.ts"
import { previewId, previewTraceId } from "../ids.ts"

/**
 * A budget the owner set: its id, the server's scope key and the policy. Its usage is computed from the spend.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BudgetPolicy {
  readonly id: string
  readonly key: string
  readonly config: typeof Budget.Type
}

/**
 * Spend as the world keeps it: the budgets, the daily cost rows and the AI requests.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Spend {
  readonly budgets: ReadonlyArray<BudgetPolicy>
  readonly costs: ReadonlyArray<typeof CostRow.Type>
  readonly requests: ReadonlyArray<typeof RequestRecord.Type>
}

const minute = 60_000
const day = 86_400_000

/**
 * The scope key the server stores a budget under, from the dimensions it names.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const budgetKey = (config: typeof Budget.Type) => {
  const scope = [config.period, config.app, config.agent, config.provider]

  return JSON.stringify(config.role || config.model ? [...scope, config.role, config.model] : scope)
}

const periodStart = (period: typeof Budget.Type["period"], now: number) => {
  const date = new Date(Math.floor(now / day) * day)

  if (period === "week") return date.getTime() - ((date.getUTCDay() + 6) % 7) * day
  if (period === "month") return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)

  return date.getTime()
}

const periodEnd = (period: typeof Budget.Type["period"], start: number) => {
  if (period === "day") return start + day
  if (period === "week") return start + 7 * day

  const date = new Date(start)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
}

const dimensions = ["app", "agent", "role", "model", "provider"] as const

const matches = (config: typeof Budget.Type, row: { readonly [K in typeof dimensions[number]]?: string | null }) =>
  dimensions.every((field) => config[field] === undefined || row[field] === config[field])

/**
 * A budget's status at `now`: spend settled in its period, held by unsettled requests, and whether it blocks.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const budgetStatus = (
  slice: Pick<Spend, "costs" | "requests">,
  policy: BudgetPolicy,
  now: number
): typeof BudgetStatus.Type => {
  const { config } = policy
  const start = periodStart(config.period, now)
  const costs = slice.costs.filter((row) => row.day >= start && matches(config, row))
  const open = slice.requests.filter((row) => row.cost === null && row.started >= start && matches(config, row))
  const settled = costs.reduce((total, row) => total + row.cost, 0)
  const held = open.reduce((total, row) => total + row.reserved, 0)
  const projected = settled + held
  const exceeded = projected >= config.limit

  return {
    id: policy.id,
    key: policy.key,
    config,
    usage: {
      limit: config.limit,
      settled,
      held,
      unresolved: open.length,
      requested: 0,
      projected,
      remaining: Math.max(0, config.limit - projected),
      exceeded,
      blocked: config.paused === true || exceeded && config.notifyOnly !== true,
      warning: projected * 100 >= config.limit * (config.notifyAt ?? 80),
      start,
      resetsAt: periodEnd(config.period, start),
      requests: costs.reduce((total, row) => total + row.requests, 0),
      tokens: costs.reduce((total, row) => total + row.input + row.output, 0)
    }
  }
}

interface Workload {
  readonly app: string
  readonly role: string
  readonly agent: string | null
  readonly provider: "anthropic" | "openai"
  readonly model: string
  readonly profile: string
}

const drafting = (agent: string | null): Workload => ({
  app: "tide",
  role: "drafting",
  agent,
  provider: "anthropic",
  model: "claude-sonnet-5-5",
  profile: "tide-draft"
})

const small = (app: string, role: string, agent: string | null): Workload => ({
  app,
  role,
  agent,
  provider: "anthropic",
  model: "claude-haiku-5-5",
  profile: "tide-small"
})

// What spends in each scenario: Tide drafts, the household's workers classify and tag, heavy adds every web app.
const workloadsOf = (cast: Cast): ReadonlyArray<Workload> => {
  if (cast.intelligence.providers.length === 0) return []
  if (cast.scenario === "setup") return [drafting(null)]

  const [researcher, curator] = cast.intelligence.agents
  const household = [
    drafting(researcher?.id ?? null),
    small("tide", "classification", null),
    small("drive", "tagging", curator?.id ?? null),
    small("photos", "classification", null)
  ]
  if (cast.scenario !== "heavy") return household

  return [
    ...household,
    ...cast.platform.apps.filter((app) => app.web && app.slug.startsWith("app-")).map((app) =>
      small(app.slug, "assist", cast.intelligence.agents.find((agent) => agent.app === app.slug)?.id ?? null)
    )
  ]
}

const historyDays = { fresh: 0, setup: 7, household: 90, heavy: 90 } as const
const requestCounts = { fresh: 0, setup: 3, household: 40, heavy: 500 } as const

const costRows = (workloads: ReadonlyArray<Workload>, days: number, now: number) => {
  const today = Math.floor(now / day)

  return Array.from({ length: days }, (_, offset) =>
    workloads.map((work, index): typeof CostRow.Type => {
      const requests = 8 + Math.round(6 * Math.cos(offset / 2 + index)) + ((offset * 13 + index * 5) % 7)
      const input = requests * (298 + index * 50)
      const output = requests * (109 + index * 2)
      const heavy = work.model === "claude-sonnet-5-5"

      return {
        day: (today - offset) * day,
        app: work.app,
        role: work.role,
        agent: work.agent,
        provider: work.provider,
        model: work.model,
        requests,
        input,
        output,
        cached: requests * 68,
        cost: heavy ? input * 2 + output * 10 : Math.round(input * 0.1 + output * 0.5),
        outstanding: offset === 0 && index === 0 ? 18000 : 0
      }
    })).flat()
}

const requestRows = (workloads: ReadonlyArray<Workload>, count: number, now: number) =>
  Array.from({ length: count }, (_, index): typeof RequestRecord.Type => {
    const work = workloads[index % workloads.length]!
    const started = now - (2 + index * 7) * minute
    // The second request is still unsettled and the fourth failed at the provider.
    const unresolved = index === 1
    const failed = index === 3
    const input = 298 + (index % 5) * 40
    const output = failed ? null : 109 + (index % 3) * 20

    return {
      id: previewId("aiRequest", index + 1),
      app: work.app,
      key: "request-" + (index + 1),
      attempt: failed ? 2 : 1,
      trace: previewTraceId(5000 + index),
      agent: work.agent,
      run: null,
      workflow: null,
      profile: work.profile,
      role: work.role,
      revision: 1,
      provider: work.provider,
      model: work.model,
      mode: "text",
      state: unresolved ? "unresolved" : failed ? "failed" : "completed",
      reason: failed ? "RateLimited" : null,
      pricing: 1,
      reserved: 18000,
      cost: unresolved || failed ? (failed ? 0 : null) : input * 2 + (output ?? 0) * 10,
      estimated: 2400,
      input: unresolved ? null : input,
      cached: unresolved ? null : 68,
      output: unresolved ? null : output,
      reasoning: null,
      tools: null,
      started,
      first: unresolved || failed ? null : started + 220,
      finished: unresolved ? null : started + 683
    }
  })
const policy = (id: string, config: typeof Budget.Type): BudgetPolicy => ({ id, key: budgetKey(config), config })

/**
 * How the server names the installed app `slug` in usage and budgets: by its installation id. An app the cast does
 * not install, such as `system`, keeps its name.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const installationIdOf = (cast: Cast, slug: string) =>
  cast.platform.apps.find((app) => app.slug === slug)?.id ?? slug

const budgetsOf = (cast: Cast): ReadonlyArray<BudgetPolicy> => {
  if (cast.intelligence.providers.length === 0) return []
  if (cast.scenario === "setup") return [policy(previewId("budget", 1), { period: "month", limit: 10_000_000 })]

  const household = [
    policy(previewId("budget", 1), { period: "month", limit: 250_000_000, notifyAt: 80 }),
    policy(previewId("budget", 2), { period: "day", app: installationIdOf(cast, "tide"), limit: 20_000_000 }),
    policy(previewId("budget", 3), {
      period: "week",
      agent: cast.intelligence.agents[0]?.id ?? "research",
      limit: 50_000_000
    })
  ]
  if (cast.scenario !== "heavy") return household

  return [
    ...household,
    ...Array.from({ length: 12 }, (_, index) =>
      policy(previewId("budget", 100 + index), {
        period: "month",
        app: installationIdOf(cast, "app-" + (index * 2 + 2)),
        limit: 5_000_000,
        notifyOnly: index % 3 === 0
      }))
  ]
}

/**
 * Build the spend of the cast at `now`. A fresh install has spent nothing.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const spend = (cast: Cast, now: number): Spend => {
  const workloads = workloadsOf(cast).map((work) => ({ ...work, app: installationIdOf(cast, work.app) }))

  return {
    budgets: budgetsOf(cast),
    costs: costRows(workloads, historyDays[cast.scenario], now),
    requests: workloads.length ? requestRows(workloads, requestCounts[cast.scenario], now) : []
  }
}
