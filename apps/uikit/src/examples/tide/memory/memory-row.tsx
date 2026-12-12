import { useCallback, useState } from "react"

import { MessageSquareTextIcon } from "lucide-react"
import type { CycleId } from "../../domain/Ids.ts"
import type { MemoryData, MemoryEntry } from "../../domain/memory/Memory.ts"

import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { EntryData, EntryField, EntryLabel, EntryMeta } from "./entry-parts.tsx"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface MemoryRowProps {
  readonly entry: MemoryEntry
  /** What the entry is about: "@envoy1084", "@cap", "Post", "You". */
  readonly scopeLabel?: string
  /** Saves the owner's new text. Without it, the entry can't be edited. */
  readonly onEdit?: (text: string, data?: MemoryData) => unknown
  /** Retires an active entry; also what Undo on an entry added from chat does. */
  readonly onRetire?: () => unknown
  /** Brings a retired entry back. */
  readonly onRestore?: () => unknown
  /** Opens with the field showing. */
  readonly editing?: boolean
  /** The weekly review's cycles, so their entries read "From the Sunday review". */
  readonly weeklyCycles?: ReadonlySet<CycleId>
  readonly className?: string
}

/**
 * One memory entry: its kind as a quiet label, the text as the owner would say it, its typed data, and where it came
 * from. An entry added from chat carries a badge with Undo; Edit changes the text in place.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function MemoryRow({
  entry,
  scopeLabel,
  onEdit,
  onRetire,
  onRestore,
  editing: startEditing = false,
  weeklyCycles,
  className
}: MemoryRowProps) {
  const [editing, setEditing] = useState(startEditing)
  const open = useCallback(() => setEditing(true), [])
  const close = useCallback(() => setEditing(false), [])
  const retire = useCallback(() => onRetire?.(), [onRetire])
  const restore = useCallback(() => onRestore?.(), [onRestore])
  const save = useCallback((text: string) => {
    setEditing(false)
    if (text !== entry.text) onEdit?.(text)
  }, [entry.text, onEdit])

  const retired = entry.status === "retired"
  const fromChat = entry.source === "chat" && !retired && onRetire !== undefined
  return (
    <article
      className={cn(
        "flex flex-col gap-2 py-3.5 not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]",
        className
      )}
    >
      <EntryLabel entry={entry} {...(scopeLabel === undefined ? {} : { scopeLabel })} />
      {editing && onEdit !== undefined ?
        <EntryField text={entry.text} saveLabel="Save" onSave={save} onCancel={close} /> :
        (
          <p
            className={cn(
              "text-[15px] leading-[22px] whitespace-pre-wrap text-pretty [overflow-wrap:anywhere]",
              retired ? "text-fg-muted" : "text-fg"
            )}
          >
            {entry.text}
          </p>
        )}
      <EntryData entry={entry} />
      <EntryMeta entry={entry} weeklyCycles={weeklyCycles}>
        {retired ? <Badge size="sm">Retired</Badge> : null}
        {fromChat ?
          (
            <Badge tone="accent" size="sm" className="pe-0.5">
              <MessageSquareTextIcon aria-hidden="true" />
              Added from chat
              <Button variant="ghost" size="xs" onClick={retire} className="h-[18px] rounded-full px-1.5 text-[11px]">
                Undo
              </Button>
            </Badge>
          ) :
          null}
        {editing ? null : (
          <span className="-my-1 ms-auto flex shrink-0 gap-0.5">
            {onEdit === undefined || retired ?
              null :
              <Button variant="ghost" size="xs" onClick={open} className="text-fg-muted">Edit</Button>}
            {onRetire === undefined || retired || fromChat ?
              null :
              <Button variant="ghost" size="xs" onClick={retire} className="text-fg-muted">Retire</Button>}
            {onRestore === undefined || !retired ?
              null :
              <Button variant="ghost" size="xs" onClick={restore} className="text-fg-muted">Restore</Button>}
          </span>
        )}
      </EntryMeta>
    </article>
  )
}
