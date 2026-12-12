import { useCallback } from "react"

import { XIcon } from "lucide-react"
import type { DraftNote } from "../../domain/api/AskApi.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"

/** The most notes Check shows on a draft. */
const MOST = 4

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface CheckNotesProps {
  readonly notes: ReadonlyArray<DraftNote>
  /** Removes one note, by its place in `notes`. */
  readonly onDismiss: (index: number) => void
  readonly className?: string
}

/**
 * What "Check with tide" found in a draft, under X's composer: at most four notes, each the issue, the line it is on
 * (quoted) and what to do instead, each dismissible. Draws nothing without notes.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function CheckNotes({ notes, onDismiss, className }: CheckNotesProps) {
  if (notes.length === 0) return null
  return (
    <ul
      data-slot="check-notes"
      aria-label="Notes from tide"
      className={cn("flex flex-col gap-2 rounded-xl bg-bg-2 p-2", className)}
    >
      {notes.slice(0, MOST).map((note, index) => (
        <CheckNote key={`${note.issue}:${note.line ?? ""}`} note={note} index={index} onDismiss={onDismiss} />
      ))}
    </ul>
  )
}

function CheckNote({ note, index, onDismiss }: {
  readonly note: DraftNote
  readonly index: number
  readonly onDismiss: (index: number) => void
}) {
  const dismiss = useCallback(() => onDismiss(index), [index, onDismiss])
  return (
    <li className="flex items-start gap-2 rounded-lg bg-bg p-3 shadow-hairline">
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-[13px] leading-[18px]">
        <p className="font-semibold text-fg text-pretty">{note.issue}</p>
        {note.line === null ? null : <q className="truncate text-fg-muted">{note.line}</q>}
        <p className="text-fg-muted text-pretty">{note.suggestion}</p>
      </div>
      <Button variant="ghost" size="icon-xs" aria-label="Dismiss" onClick={dismiss}>
        <XIcon />
      </Button>
    </li>
  )
}
