import { useAtomValue } from "@effect/atom-react/Hooks"
import type { MemoryId } from "@envoyos/tide-domain/Ids"
import type { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@envoyos/tide-ui/sheet"
import { MemoryRow } from "@envoyos/tide-ui/tide/memory/memory-row"
import { ProposalRow } from "@envoyos/tide-ui/tide/memory/proposal-row"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useCallback } from "react"
import { memoryListAtom } from "../../../atoms/memory.ts"
import { useMemoryMove } from "../../../hooks/useMemoryMove.ts"
import { appName } from "../../../lib/identity.ts"

const EVERY_STATUS = { status: "active,proposed,retired" } as const

function Proposal({ entry }: { readonly entry: MemoryEntry }) {
  const run = useMemoryMove()
  const accept = useCallback(() => run({ _tag: "Accept", id: entry.id }, "Couldn't accept it"), [entry.id, run])
  const edit = useCallback(async (text: string) => {
    if (await run({ _tag: "Update", id: entry.id, changes: { text } }, "Couldn't save your words")) {
      await run({ _tag: "Accept", id: entry.id }, "Couldn't accept it")
    }
  }, [entry.id, run])
  const reject = useCallback(
    (why?: string) =>
      run({ _tag: "Reject", id: entry.id, ...(why === undefined ? {} : { why }) }, "Couldn't turn it down"),
    [entry.id, run]
  )
  return <ProposalRow entry={entry} onAccept={accept} onEdit={edit} onReject={reject} />
}

function Learned({ entry }: { readonly entry: MemoryEntry }) {
  const run = useMemoryMove()
  // Undo on what the cycle made active retires it; on what it retired, brings it back.
  const retire = useCallback(() => run({ _tag: "Retire", id: entry.id }, "Couldn't undo it"), [entry.id, run])
  const restore = useCallback(() => run({ _tag: "Restore", id: entry.id }, "Couldn't bring it back"), [entry.id, run])
  return entry.status === "retired" ?
    <MemoryRow entry={entry} onRestore={restore} /> :
    <MemoryRow entry={entry} onRetire={retire} />
}

/**
 * "What tide learned": the proposals waiting on the owner (Accept, Edit, Reject), then what the last cycle wrote,
 * promoted or retired, each with Undo.
 */
export function LearnedSheet({ open, onOpenChange, learned }: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly learned: ReadonlyArray<MemoryId>
}) {
  const entries = useAtomValue(memoryListAtom(EVERY_STATUS))
  const all = AsyncResult.isSuccess(entries) ? entries.value.items : []
  const proposals = all.filter((entry) =>
    entry.status === "proposed" || (entry.status === "active" && entry.retireProposal !== null)
  )
  const taught = all.filter((entry) => learned.includes(entry.id))

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size="lg">
        <SheetHeader>
          <SheetTitle>What {appName} learned</SheetTitle>
          <SheetDescription>Your agent reads memory before every cycle. Change anything here.</SheetDescription>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          {proposals.length === 0 ? null : (
            <section className="flex flex-col gap-2">
              <h3 className="text-[13px] leading-[18px] font-semibold text-fg-muted">Proposed</h3>
              <ul className="flex flex-col divide-y divide-divider">
                {proposals.map((entry) => (
                  <li key={entry.id}>
                    <Proposal entry={entry} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {taught.length === 0 ? null : (
            <section className="flex flex-col gap-2">
              <h3 className="text-[13px] leading-[18px] font-semibold text-fg-muted">From the last cycle</h3>
              <ul className="flex flex-col divide-y divide-divider">
                {taught.map((entry) => (
                  <li key={entry.id}>
                    <Learned entry={entry} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
