import { useAtomValue } from "@effect/atom-react/Hooks"
import { Button } from "@envoyos/tide-ui/button"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { SparklesIcon } from "lucide-react"
import { useCallback, useMemo, useState } from "react"
import { cyclesAtom } from "../../../atoms/cycles.ts"
import { memoryHistoryAtom, memoryListAtom } from "../../../atoms/memory.ts"
import { learnedOf } from "../model/session.ts"
import { LearnedSheet } from "./LearnedSheet.tsx"

const WAITING = { status: "active,proposed" } as const

/**
 * One line when the last cycle wrote, promoted or retired memory, or proposals wait; it opens "What tide learned".
 * Nothing otherwise.
 */
export function LearnedNotice() {
  const cycles = useAtomValue(cyclesAtom)
  const history = useAtomValue(memoryHistoryAtom(undefined))
  const entries = useAtomValue(memoryListAtom(WAITING))
  const [open, setOpen] = useState(false)
  const show = useCallback(() => setOpen(true), [])

  const notice = useMemo(() => {
    if (!AsyncResult.isSuccess(cycles) || !AsyncResult.isSuccess(history) || !AsyncResult.isSuccess(entries)) {
      return undefined
    }
    const last = cycles.value.find((cycle) => cycle.status === "finished") ?? null
    const proposed =
      entries.value.items.filter((entry) => entry.status === "proposed" || entry.retireProposal !== null).length
    return learnedOf(history.value.items, proposed, last?.id ?? null)
  }, [cycles, entries, history])

  if (notice?.words == null) return null
  return (
    <>
      <div className="flex items-center gap-3 rounded-[14px] bg-accent-50 px-4 py-3">
        <SparklesIcon aria-hidden="true" className="size-4 shrink-0 text-accent-700" />
        <p className="min-w-0 flex-1 text-[14px] leading-5 text-fg text-pretty">{notice.words}</p>
        <Button size="sm" variant="secondary" onClick={show}>Review</Button>
      </div>
      <LearnedSheet open={open} onOpenChange={setOpen} learned={notice.learned} />
    </>
  )
}
