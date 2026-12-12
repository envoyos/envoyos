// Heavy's agent cycles: six over three days, morning and evening, the newest still running. Every summary is made up.
import { Cycle } from "@envoyos/tide-domain/cycles/Cycle"
import type { AccountId, CycleId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import { previewId } from "./ids.ts"

const HOUR = 3_600_000
const MINUTE = 60_000

const SUMMARIES = [
  "Three replies to posts climbing in your niche, one post for Thursday, and a lesson: question hooks get replies.",
  "Two replies to people waiting since yesterday; proposed dropping threads about tooling.",
  "A quiet morning: one reply, nothing worth a post.",
  "A thread from last week's best post, and two replies to people in your inner circle.",
  "Caught up after a missed evening: four replies, one visual idea."
]

/** The cycles, newest first: one running since a few minutes ago, then five finished, about twelve hours apart. */
export const heavyCycles = (now: number, accounts: ReadonlyArray<AccountId>): Array<Cycle> => {
  const counts = (created: number, written: number) => ({
    accounts: accounts.map((accountId, index) => ({
      accountId,
      suggestions: { created: index === 0 ? created : 1, updated: 0, withdrawn: 0 },
      memory: { written: index === 0 ? written : 0, promoted: index === 0 ? 1 : 0, retired: 0 }
    }))
  })
  const running = new Cycle({
    id: previewId("cycle", 6) as CycleId,
    trigger: "automation",
    client: "T3 Code 1.0",
    status: "running",
    since: DateTime.makeUnsafe(now - 9 * HOUR),
    startedAt: DateTime.makeUnsafe(now - 4 * MINUTE),
    finishedAt: null,
    summary: null,
    counts: null
  })
  const finished = SUMMARIES.map((summary, index) => {
    const startedAt = now - (2 + index * 12) * HOUR
    return new Cycle({
      id: previewId("cycle", 5 - index) as CycleId,
      trigger: index === 3 ? "manual" : "automation",
      client: "T3 Code 1.0",
      status: "finished",
      since: DateTime.makeUnsafe(startedAt - 12 * HOUR),
      startedAt: DateTime.makeUnsafe(startedAt),
      finishedAt: DateTime.makeUnsafe(startedAt + 9 * MINUTE),
      summary,
      counts: counts(4 - (index % 3), 2)
    })
  })
  return [running, ...finished]
}
