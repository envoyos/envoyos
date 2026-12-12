// The best times heatmap in words: what it was made from, and its best hour.
import { type BestTimesGrid, MIN_POSTS_FOR_OWN } from "@envoyos/tide-domain/results/BestTimes"

/** What the grid was made from, as the line under the heatmap says it; `null` when there's nothing yet. */
export const basisCaption = (basis: BestTimesGrid["basis"]): string | null => {
  switch (basis) {
    case "posts":
      return "From your posts and when your followers are active"
    case "audience":
      return `From when your followers are active: post ${MIN_POSTS_FOR_OWN} times to see your own`
    case "none":
      return null
  }
}

const DAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"] as const

/** The best time to post, in words: "Tuesdays at 20:00"; `null` with none. */
export const bestTimeWords = (best: ReadonlyArray<{ readonly weekday: number; readonly hour: number }>) => {
  const first = best[0]
  return first === undefined ? null : `${DAYS[first.weekday] ?? ""} at ${String(first.hour).padStart(2, "0")}:00`
}
