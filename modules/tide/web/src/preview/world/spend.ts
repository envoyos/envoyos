// What Heavy's server models spent: 30 made-up days of spend by job, a few dollars a day, the same on every load.
import type { SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import type { ModelJob } from "@envoyos/tide-domain/models/Jobs"

const DAY = 86_400_000

/** The server's own month cap for the models (`AI_MONTHLY_USD`), in dollars. */
export const SERVER_MONTH_USD = 150
const SONNET = "claude-sonnet-5-5"
const HAIKU = "claude-haiku-5-5"

/** Each job's usual day: calls and what one costs, in micro-dollars. Rare jobs run every few days. */
const DAYS_OF: ReadonlyArray<{
  readonly job: ModelJob
  readonly model: string
  readonly calls: number
  readonly each: number
  readonly every?: number
}> = [
  { job: "ask", model: SONNET, calls: 28, each: 11_000 },
  { job: "askTitle", model: HAIKU, calls: 9, each: 350 },
  { job: "askNotes", model: HAIKU, calls: 26, each: 400 },
  { job: "screenshotRead", model: HAIKU, calls: 2, each: 1_600, every: 2 },
  { job: "matchJudge", model: HAIKU, calls: 3, each: 420 },
  { job: "morningBrief", model: HAIKU, calls: 1, each: 900 },
  { job: "feedbackReasons", model: HAIKU, calls: 18, each: 380 },
  { job: "tagger", model: HAIKU, calls: 5, each: 1_100 },
  { job: "personSummary", model: HAIKU, calls: 5, each: 2_000, every: 7 },
  { job: "driftTriage", model: SONNET, calls: 1, each: 48_000, every: 11 },
  { job: "lightRefresh", model: SONNET, calls: 1, each: 310_000, every: 9 }
]

// A wobble from 0.5 to 1.5 that is the same for a day and job on every load.
const wobble = (day: number, job: number): number => 0.5 + ((day * 7919 + job * 104_729) % 1000) / 1000

const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10)

/** Spend for the 30 UTC days up to `now`'s, newest first, as `GET /models/spend` answers it. */
export const heavySpend = (now: number): Array<SpendRow> =>
  Array.from({ length: 30 }, (_, ago) => ago).flatMap((ago) =>
    DAYS_OF.flatMap((usual, index) => {
      if (usual.every !== undefined && ago % usual.every !== 0) return []
      const calls = Math.max(1, Math.round(usual.calls * wobble(ago, index)))
      return [{
        day: dayOf(now - ago * DAY),
        job: usual.job,
        model: usual.model,
        calls,
        costMicros: calls * usual.each
      }]
    })
  )

/** What was spent on the UTC day of `now`, and in its month, in micro-dollars. */
export const spentOf = (
  rows: ReadonlyArray<SpendRow>,
  now: number
): { readonly day: number; readonly month: number } => {
  const day = dayOf(now)
  const month = day.slice(0, 7)
  return rows.reduce(
    (total, row) => ({
      day: total.day + (row.day === day ? row.costMicros : 0),
      month: total.month + (row.day.startsWith(month) ? row.costMicros : 0)
    }),
    { day: 0, month: 0 }
  )
}
