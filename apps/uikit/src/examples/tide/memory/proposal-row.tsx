import { type ChangeEvent, type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react"

import type { CycleId } from "../../domain/Ids.ts"
import type { MemoryEntry } from "../../domain/memory/Memory.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { Textarea } from "@envoyos/ui/textarea"
import { EntryData, EntryField, EntryLabel, EntryMeta } from "./entry-parts.tsx"
import { authorWords } from "./memory-words.ts"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface ProposalRowProps {
  /** An entry with status "proposed", or an active one an agent proposes to retire. */
  readonly entry: MemoryEntry
  /** What the entry is about: "@envoy1084", "@cap", "Post", "You". */
  readonly scopeLabel?: string
  readonly onAccept: () => unknown
  /** Accepts the entry with the owner's text. */
  readonly onEdit: (text: string) => unknown
  /** Rejects it, with why when the owner says. */
  readonly onReject: (why?: string) => unknown
  /** The weekly review's cycles, so their proposals read "From the Sunday review". */
  readonly weeklyCycles?: ReadonlySet<CycleId>
  readonly className?: string
}

/**
 * An entry waiting for the owner, drawn like a memory row, with Accept, Edit (change the text, then accept it) and
 * Reject (with an optional why the agent reads). A proposal to retire says who proposed it and why.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ProposalRow({
  entry,
  scopeLabel,
  onAccept,
  onEdit,
  onReject,
  weeklyCycles,
  className
}: ProposalRowProps) {
  const [step, setStep] = useState<"deciding" | "editing" | "rejecting">("deciding")
  const decide = useCallback(() => setStep("deciding"), [])
  const edit = useCallback(() => setStep("editing"), [])
  const reject = useCallback(() => setStep("rejecting"), [])
  const accept = useCallback(() => onAccept(), [onAccept])
  const save = useCallback((text: string) => text === entry.text ? onAccept() : onEdit(text), [
    entry.text,
    onAccept,
    onEdit
  ])
  const retire = entry.retireProposal

  return (
    <article
      className={cn(
        "flex flex-col gap-2 py-3.5 not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]",
        className
      )}
    >
      <EntryLabel entry={entry} {...(scopeLabel === undefined ? {} : { scopeLabel })} />
      {step === "editing" ?
        <EntryField text={entry.text} saveLabel="Save and accept" onSave={save} onCancel={decide} /> :
        (
          <p className="text-[15px] leading-[22px] whitespace-pre-wrap text-fg text-pretty [overflow-wrap:anywhere]">
            {entry.text}
          </p>
        )}
      <EntryData entry={entry} />
      {retire === null ?
        null :
        (
          <p className="text-[13px] leading-[18px] text-fg text-pretty">
            <span className="font-medium">Retire this, proposed {authorWords(retire.by)}:</span> {retire.why}
          </p>
        )}
      <EntryMeta entry={entry} weeklyCycles={weeklyCycles} />
      {step === "deciding" ?
        (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="primary" size="sm" onClick={accept}>{retire === null ? "Accept" : "Retire it"}</Button>
            {retire === null ? <Button variant="secondary" size="sm" onClick={edit}>Edit</Button> : null}
            <Button variant="ghost" size="sm" onClick={reject}>{retire === null ? "Reject" : "Keep it"}</Button>
          </div>
        ) :
        null}
      {step === "rejecting"
        ? <RejectField label={retire === null ? "Reject" : "Keep it"} onReject={onReject} onCancel={decide} />
        : null}
    </article>
  )
}

function RejectField({ label, onReject, onCancel }: {
  readonly label: string
  readonly onReject: (why?: string) => unknown
  readonly onCancel: () => unknown
}) {
  const [why, setWhy] = useState("")
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => field.current?.focus(), [])
  const write = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => setWhy(event.target.value), [])
  const confirm = useCallback(() => {
    const trimmed = why.trim()
    return trimmed === "" ? onReject() : onReject(trimmed)
  }, [onReject, why])
  const keys = useCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
      return
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      confirm()
    }
  }, [confirm, onCancel])

  return (
    <div className="flex flex-col gap-2 pt-1">
      <Textarea
        ref={field}
        aria-label="Why not"
        value={why}
        onChange={write}
        onKeyDown={keys}
        maxLength={500}
        placeholder="Why not? Optional, and your agent reads it."
        className="min-h-[64px] text-[14px] leading-5"
      />
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button variant="danger-soft" size="sm" onClick={confirm}>{label}</Button>
      </div>
    </div>
  )
}
