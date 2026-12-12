import type { MemoryChange } from "@envoyos/tide-domain/api/MemoryApi"
import type { MemoryId } from "@envoyos/tide-domain/Ids"

const LEARNING = new Set(["created", "promoted", "retired"])

/** What the last cycle taught memory, and what waits on the owner, for "What tide learned". */
export interface Learned {
  /** The entries the cycle wrote, promoted or retired. */
  readonly learned: ReadonlyArray<MemoryId>
  readonly proposed: number
  /** The notice's line; `null` when there is nothing to say. */
  readonly words: string | null
}

const things = (count: number) => count === 1 ? "1 thing" : `${count} things`

/**
 * What the cycle `cycleId` wrote, promoted or retired (from memory's history), and how many proposals wait, in one
 * line: "Your agent learned 3 things and proposes 2.", "2 proposals wait for you.", or none.
 */
export const learnedOf = (
  changes: ReadonlyArray<Pick<MemoryChange, "event">>,
  proposed: number,
  cycleId: string | null
): Learned => {
  const learned = [
    ...new Set(
      changes.flatMap(({ event }) =>
        cycleId !== null && event.by.kind === "cycle" && event.by.cycleId === cycleId &&
          LEARNING.has(event.data.kind) && !(event.data.kind === "created" && event.data.status === "proposed")
          ? [event.memoryId]
          : []
      )
    )
  ]
  const words = learned.length > 0 && proposed > 0
    ? `Your agent learned ${things(learned.length)} and proposes ${proposed}.`
    : learned.length > 0
    ? `Your agent learned ${things(learned.length)}.`
    : proposed > 0
    ? `${proposed === 1 ? "1 proposal waits" : `${proposed} proposals wait`} for you.`
    : null
  return { learned, proposed, words }
}
