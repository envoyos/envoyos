// Settings → AI in words: the budget, each job grouped by when it stops, and spend by day and by job.
import type { ModelsStatus, SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import { JOBS, type JobTier, type ModelJob, type SpendCheck } from "@envoyos/tide-domain/models/Jobs"

const MICROS = 1_000_000
const DAY_MS = 86_400_000
const USD = new Intl.NumberFormat("en", { style: "currency", currency: "USD" })

/**
 * Micro-dollars as people read money: whole cents under a dollar ("42¢"), "under 1¢" for a sliver, dollars and cents
 * above ("$1.23"); nothing spent is "$0".
 */
export const dollars = (micros: number): string => {
  if (micros <= 0) return "$0"
  if (micros < 10_000) return "under 1¢"
  if (micros < MICROS) return `${Math.round(micros / 10_000)}¢`
  return USD.format(micros / MICROS)
}

/** A cap as typed in dollars: "$8", "$150", "$0.50". */
export const capDollars = (micros: number): string =>
  micros % MICROS === 0 ? `$${micros / MICROS}` : USD.format(micros / MICROS)

/** The budget in a line: today's spend and the month's against their caps. */
export const spendWords = (status: Pick<ModelsStatus, "day" | "month">): string =>
  `${dollars(status.day.spentMicros)} of ${capDollars(status.day.capMicros)} today, ${
    dollars(status.month.spentMicros)
  } of ${capDollars(status.month.capMicros)} this month.`

/** A job's state in words: on, off, paused until a cap resets, or not built yet. */
export const checkWords = (check: SpendCheck, later: boolean): string => {
  if (later) return "Coming later"
  switch (check._tag) {
    case "Ok":
      return "On"
    case "Off":
      return "Off"
    case "Deferred":
    case "Stopped":
      return check.until === "tomorrow" ? "Paused until midnight UTC" : "Paused until next month"
  }
}

/** One job as Settings lists it. */
export interface JobRow {
  readonly job: ModelJob
  readonly label: string
  readonly description: string
  /** The owner's switch. */
  readonly on: boolean
  readonly words: string
  /** A job a later phase turns on: shown, switched off and disabled. */
  readonly later: boolean
}

export interface JobGroup {
  readonly tier: JobTier
  readonly title: string
  readonly jobs: ReadonlyArray<JobRow>
}

/** The tiers in the order Settings shows them, owner-facing first. */
export const TIERS: ReadonlyArray<{ readonly tier: JobTier; readonly title: string }> = [
  { tier: 3, title: "For you" },
  { tier: 2, title: "Between cycles" },
  { tier: 1, title: "In the background" }
]

/** Every job the status lists, grouped by tier ("For you", "Between cycles", "In the background"), in that order. */
export const jobGroups = (status: Pick<ModelsStatus, "jobs">): ReadonlyArray<JobGroup> =>
  TIERS.map(({ tier, title }) => ({
    tier,
    title,
    jobs: status.jobs.flatMap(({ job, on, check }) => {
      const info = JOBS[job]
      if (info.tier !== tier) return []
      const later = info.phase !== "07"
      return [{
        job,
        label: info.label,
        description: info.description,
        on: on && !later,
        words: checkWords(check, later),
        later
      }]
    })
  })).filter((group) => group.jobs.length > 0)

/** One UTC day's spend, split by tier. */
export interface SpendDay {
  readonly day: string
  readonly byTier: Readonly<Record<JobTier, number>>
}

/** The last `days` UTC days up to `now`'s, oldest first, each with its spend by tier (days with none at zero). */
export const spendByDay = (rows: ReadonlyArray<SpendRow>, days: number, now: number): ReadonlyArray<SpendDay> =>
  Array.from({ length: days }, (_, index) => {
    const day = new Date(now - (days - 1 - index) * DAY_MS).toISOString().slice(0, 10)
    const byTier: Record<JobTier, number> = { 1: 0, 2: 0, 3: 0 }
    for (const row of rows) if (row.day === day) byTier[JOBS[row.job].tier] += row.costMicros
    return { day, byTier }
  })

/** Each job's calls and cost over the rows, the costliest first. */
export const spendByJob = (
  rows: ReadonlyArray<SpendRow>
): ReadonlyArray<{ readonly job: ModelJob; readonly calls: number; readonly costMicros: number }> => {
  const totals = new Map<ModelJob, { calls: number; costMicros: number }>()
  for (const row of rows) {
    const total = totals.get(row.job) ?? { calls: 0, costMicros: 0 }
    totals.set(row.job, { calls: total.calls + row.calls, costMicros: total.costMicros + row.costMicros })
  }
  return [...totals].map(([job, total]) => ({ job, ...total })).toSorted((a, b) => b.costMicros - a.costMicros)
}
