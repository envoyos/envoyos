// Settings → AI in words: the budget, each job grouped by when it stops, and spend by day and by role.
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

const spendPeriod = ({ spentMicros, capMicros }: ModelsStatus["day"]) =>
  dollars(spentMicros) + (capMicros === null ? "" : " of " + capDollars(capMicros))

/** Application-wide caps only. The gateway also checks more specific policies. */
export const spendWords = (status: Pick<ModelsStatus, "day" | "month">): string =>
  `${spendPeriod(status.day)} today, ${spendPeriod(status.month)} this month.`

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

/** Settled cost by role, including calls from other gateway clients. */
export const spendByDay = (rows: ReadonlyArray<SpendRow>, days: number, now: number) =>
  Array.from({ length: days }, (_, index) => {
    const day = new Date(now - (days - 1 - index) * DAY_MS).toISOString().slice(0, 10)
    const parts = { 1: 0, 2: 0, 3: 0 }

    for (const row of rows) {
      if (row.day !== day) continue
      parts[row.role === "drafting" ? 1 : row.role === "classification" ? 2 : 3] += row.costMicros
    }

    return { day, parts }
  })

/** Most expensive roles first. */
export const spendByRole = (rows: ReadonlyArray<SpendRow>) => {
  const totals = new Map<string, { calls: number; costMicros: number }>()

  for (const row of rows) {
    const total = totals.get(row.role) ?? { calls: 0, costMicros: 0 }
    totals.set(row.role, { calls: total.calls + row.calls, costMicros: total.costMicros + row.costMicros })
  }

  return [...totals].map(([role, total]) => ({ role, ...total })).toSorted((a, b) => b.costMicros - a.costMicros)
}
