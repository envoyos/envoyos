import type { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import { ProposalRow } from "@envoyos/tide-ui/tide/memory/proposal-row"
import { CircleCheckIcon, CircleMinusIcon } from "lucide-react"
import { useCallback, useState } from "react"
import { useMemoryMove } from "../../../hooks/useMemoryMove.ts"

/**
 * A memory Ask proposed ("Save this?"): Accept, Edit then accept, or Reject, through memory's own moves. Once decided
 * it says so in a line, since the conversation keeps the entry as it was proposed.
 */
export function SaveThis({ entry }: { readonly entry: MemoryEntry }) {
  const run = useMemoryMove()
  const [decided, setDecided] = useState<"saved" | "dropped" | null>(null)
  const accept = useCallback(async () => {
    if (await run({ _tag: "Accept", id: entry.id }, "Couldn't save it")) setDecided("saved")
  }, [entry.id, run])
  const reject = useCallback(async (why?: string) => {
    const move = { _tag: "Reject", id: entry.id, ...(why === undefined ? {} : { why }) } as const
    if (await run(move, "Couldn't turn it down")) setDecided("dropped")
  }, [entry.id, run])
  const edit = useCallback(async (text: string) => {
    if (await run({ _tag: "Update", id: entry.id, changes: { text } }, "Couldn't save it")) await accept()
  }, [accept, entry.id, run])

  if (decided !== null || entry.status !== "proposed") {
    const saved = decided === "saved" || (decided === null && entry.status === "active")
    return (
      <p className="flex items-center gap-2 text-[13px] leading-[18px] text-fg-muted">
        {saved ?
          <CircleCheckIcon aria-hidden="true" className="size-3.5 shrink-0 text-valid-fg" /> :
          <CircleMinusIcon aria-hidden="true" className="size-3.5 shrink-0 text-icon" />}
        <span className="min-w-0 text-pretty">
          {saved ? `Saved to memory: ${entry.text}` : `Not saved: ${entry.text}`}
        </span>
      </p>
    )
  }
  return (
    <ProposalRow
      entry={entry}
      onAccept={accept}
      onEdit={edit}
      onReject={reject}
      className="rounded-[14px] bg-bg px-4 shadow-card dark:bg-bg-2"
    />
  )
}
