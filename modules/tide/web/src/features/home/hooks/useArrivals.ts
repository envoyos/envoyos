import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { useCallback, useMemo, useState } from "react"

interface Seen {
  /** The accounts shown when these were seen; another scope starts over. */
  readonly scope: string
  readonly ids: ReadonlySet<string>
}

export interface Arrivals {
  /** What the list shows: everything waiting when Home opened, and what was revealed since. */
  readonly shown: ReadonlyArray<Suggestion> | undefined
  /** What arrived while Home was open, newest first, held back until revealed. */
  readonly arrivals: ReadonlyArray<Suggestion>
  readonly reveal: () => void
}

const NONE: ReadonlyArray<Suggestion> = []

/**
 * Holds back the suggestions that arrive while Home is open, as X holds back new posts, so no row moves under the
 * reader. Everything waiting when Home opens (or when the accounts shown change, or once the list was cleared) counts
 * as seen; a suggestion that leaves and comes back (a refused move rolled back) stays seen.
 */
export function useArrivals(waiting: ReadonlyArray<Suggestion> | undefined, scope: string): Arrivals {
  const [seen, setSeen] = useState<Seen | null>(null)

  // Seeded while rendering, so the first list already shows what waits instead of holding it back. With nothing seen
  // left in the list, nothing would move under the reader, so what arrived shows straight away.
  const stale = waiting !== undefined && (
    seen === null || seen.scope !== scope || (waiting.length > 0 && !waiting.some((entry) => seen.ids.has(entry.id)))
  )
  // React renders again straight away, before anything shows, so this render's split below is never seen.
  if (stale) setSeen({ scope, ids: new Set(waiting.map((entry) => entry.id as string)) })

  const split = useMemo(() => {
    if (waiting === undefined || seen === null) return { shown: undefined, arrivals: NONE }
    const arrivals = waiting
      .filter((entry) => !seen.ids.has(entry.id))
      .toSorted((a, b) => b.createdAt.epochMilliseconds - a.createdAt.epochMilliseconds)
    return arrivals.length === 0 ?
      { shown: waiting, arrivals: NONE } :
      { shown: waiting.filter((entry) => seen.ids.has(entry.id)), arrivals }
  }, [seen, waiting])

  const arrived = split.arrivals
  const reveal = useCallback(() => {
    setSeen((before) =>
      before === null
        ? before
        : { scope: before.scope, ids: new Set([...before.ids, ...arrived.map((entry) => entry.id)]) }
    )
  }, [arrived])

  return { shown: split.shown, arrivals: arrived, reveal }
}
