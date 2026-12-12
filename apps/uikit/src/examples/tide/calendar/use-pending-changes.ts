import { useCallback, useMemo, useState } from "react"

import { useHaptics } from "@envoyos/ui/haptics"
import type { CalendarDraft, CalendarPost } from "./model.ts"
import { type Pending, pendingId, withPending } from "./pending.ts"

const bump = (counts: ReadonlyMap<string, number>, id: string) => new Map(counts).set(id, (counts.get(id) ?? 0) + 1)

/**
 * Optimistic changes: each shows at once, then stays until its promise settles. A refused one is rolled back, and the
 * post it was about shakes (`refused` counts refusals per id); a confirmed one settles (`settled`).
 */
export function usePendingChanges(posts: ReadonlyArray<CalendarPost>, drafts: ReadonlyArray<CalendarDraft>) {
  const [pending, setPending] = useState<ReadonlyMap<string, Pending>>(new Map())
  const [settled, setSettled] = useState<ReadonlyMap<string, number>>(new Map())
  const [refused, setRefused] = useState<ReadonlyMap<string, number>>(new Map())
  const haptic = useHaptics()

  const shown = useMemo(() => withPending(posts, drafts, pending.values()), [posts, drafts, pending])

  const run = useCallback((change: Pending, commit: () => Promise<void>) => {
    const id = pendingId(change)
    setPending((current) => new Map(current).set(id, change))
    if (change.kind !== "unschedule") setSettled((counts) => bump(counts, id))

    // Only the latest change to an id clears it: an older one settling late leaves the newer in place
    const clear = () =>
      setPending((current) => {
        if (current.get(id) !== change) return current
        const next = new Map(current)
        next.delete(id)
        return next
      })
    commit().then(clear, () => {
      clear()
      haptic("error")
      setRefused((counts) => bump(counts, id))
    })
  }, [haptic])

  return { shown, settled, refused, run }
}
