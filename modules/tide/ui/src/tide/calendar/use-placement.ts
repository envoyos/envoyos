import { format } from "date-fns"
import { useCallback, useEffect, useState } from "react"

import type { CalendarDraft } from "./model.ts"
import { firstSlot, type PlacementGrid, stepSlot } from "./placement.ts"

/** A draft placed without a drag, and the slot it would take. */
export interface Placing {
  readonly draft: CalendarDraft
  readonly start: Date
}

const dayKey = (date: Date) => format(date, "yyyy-MM-dd")

/**
 * Placing a draft without a drag: picked, it starts at the first free-ish slot; the arrow keys (read on the window, so a
 * click on the grid doesn't end it) or `move` step it, Enter or `commit` schedules it, Escape or `cancel` gives it back.
 * Each step says where it would go, and what the rules say about it.
 */
export function usePlacement({
  drafts,
  days,
  now,
  grid,
  noteAt,
  when,
  announce,
  onStart,
  onReveal,
  onCommit,
  onCancel
}: {
  /** The drafts waiting: one scheduled elsewhere while it is placed ends the placement. */
  readonly drafts: ReadonlyArray<CalendarDraft>
  readonly days: ReadonlyArray<Date>
  readonly now: Date
  readonly grid: PlacementGrid
  /** Why `at` is amber or resists for `draft`, in a word or two. */
  readonly noteAt: (draft: CalendarDraft, at: Date) => string | undefined
  readonly when: (at: Date) => string
  readonly announce: (text: string) => void
  readonly onStart: () => void
  /** The slot left the days on screen: show its period. */
  readonly onReveal: (at: Date) => void
  readonly onCommit: (draft: CalendarDraft, at: Date) => void
  readonly onCancel: (draft: CalendarDraft) => void
}) {
  const [chosen, setPlacing] = useState<Placing | null>(null)
  const placing = chosen && drafts.some((draft) => draft.id === chosen.draft.id) ? chosen : null

  const say = useCallback((draft: CalendarDraft, at: Date, prefix = "") => {
    const note = noteAt(draft, at)
    return `${prefix}${when(at)}${note === undefined ? "" : `. ${note}`}`
  }, [noteAt, when])

  const start = useCallback((draft: CalendarDraft) => {
    onStart()
    if (placing?.draft.id === draft.id) return
    const at = placing?.start ?? firstSlot(days, now, grid)
    setPlacing({ draft, start: at })
    announce(`${say(draft, at, "Placing. ")}. Arrows move it, Enter schedules, Escape cancels.`)
  }, [announce, days, grid, now, onStart, placing, say])

  const move = useCallback((at: Date) => {
    if (!placing) return
    if (!days.some((day) => dayKey(day) === dayKey(at))) onReveal(at)
    setPlacing({ draft: placing.draft, start: at })
    announce(say(placing.draft, at))
  }, [announce, days, onReveal, placing, say])

  const cancel = useCallback(() => {
    if (!placing) return
    setPlacing(null)
    announce("Cancelled")
    onCancel(placing.draft)
  }, [announce, onCancel, placing])

  const commit = useCallback(() => {
    if (!placing) return
    setPlacing(null)
    onCommit(placing.draft, placing.start)
  }, [onCommit, placing])

  useEffect(() => {
    if (!placing) return undefined
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && target.closest("input, textarea, [contenteditable=true], [role=dialog]")) {
        return
      }
      if (event.key === "Escape") cancel()
      else if (event.key === "Enter") commit()
      else {
        const next = stepSlot(placing.start, event.key, grid)
        if (!next && !event.key.startsWith("Arrow")) return
        if (next) move(next)
      }
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [cancel, commit, grid, move, placing])

  return { placing, start, move, cancel, commit }
}
