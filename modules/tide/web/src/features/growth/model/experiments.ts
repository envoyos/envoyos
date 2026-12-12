// Experiments in words: where one stands, how long it has left, and what its interval says about an arm against the
// first (the baseline the server compares with).
import type { Experiment, ExperimentState } from "@envoyos/tide-domain/experiments/Experiment"

/** What an experiment varies, as its card says it. */
export const VARIABLE_WORDS: Readonly<Record<Experiment["variable"], string>> = {
  hook: "How it opens",
  format: "Format",
  length: "Length",
  time: "Time of day"
}

/** Where an experiment stands: running, running with enough posts to judge (due), done, or abandoned. */
export type ExperimentPhase = "running" | "due" | "done" | "abandoned"

export const phaseOf = (experiment: Pick<Experiment, "status">, state: Pick<ExperimentState, "due">): ExperimentPhase =>
  experiment.status === "running" ? (state.due ? "due" : "running") : experiment.status

const DAY = 86_400_000

/** How long a running experiment has: "12 days left", "1 day left", "Ends today". */
export const daysLeftWords = (endsAt: number, now: number): string => {
  const days = Math.ceil((endsAt - now) / DAY)
  return days <= 0 ? "Ends today" : days === 1 ? "1 day left" : `${days} days left`
}

const times = (value: number) => `${Math.abs(value).toFixed(1)}×`

/**
 * An arm's interval against the first arm, in words. The interval is the difference in median impressions, in
 * multiples of the account's median, with 90% confidence: wholly above zero it beats the first, wholly below it
 * trails, across zero there's no clear difference yet; none means too few posts to compare.
 */
export const intervalWords = (
  arm: string,
  first: string,
  interval: { readonly diff: number; readonly low: number; readonly high: number } | null
): string => {
  if (interval === null) return `Too few posts to compare ${arm} with ${first} yet`
  if (interval.low > 0) return `${arm} beats ${first} by ${times(interval.low)} to ${times(interval.high)} your median`
  if (interval.high < 0) {
    return `${arm} trails ${first} by ${times(interval.high)} to ${times(interval.low)} your median`
  }
  return `No clear difference between ${arm} and ${first} yet`
}
