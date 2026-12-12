import { type ChangeEvent, type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react"

import { MessageSquareTextIcon } from "lucide-react"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { Textarea } from "@envoyos/ui/textarea"
import { FeedbackPopover, type FeedbackProps } from "./feedback-popover.tsx"

/** The most a note holds: what the server keeps. */
const NOTE_LIMIT = 2000

export interface NoteDialogProps extends FeedbackProps {
  /** The newest note, shown above the field for context; `null` for none. */
  readonly previous: string | null
  /** Saves the note, trimmed; an empty one can't be saved. */
  readonly onSave: (text: string) => unknown
}

/**
 * A note for the agent on a suggestion. A note is added to the suggestion's log, never replaced or removed: the newest
 * shows on the row, and the agent reads them all. Anchored to the row; ⌘↩ saves.
 */
export function NoteDialog({ open, onOpenChange, anchor, ...props }: NoteDialogProps) {
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  // The content leaves the page while closed, so each opening starts with an empty field.
  return (
    <FeedbackPopover open={open} anchor={anchor} onOpenChange={onOpenChange} title="Note for your agent">
      <NoteBody {...props} onClose={close} />
    </FeedbackPopover>
  )
}

function NoteBody({ previous, onSave, onClose }: Omit<NoteDialogProps, keyof FeedbackProps> & {
  readonly onClose: () => void
}) {
  const [text, setText] = useState("")
  const fieldId = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  // The field takes focus as the dialog opens, so the note is written at once.
  useEffect(() => field.current?.focus(), [])
  const trimmed = text.trim()
  const write = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => setText(event.target.value), [])
  const save = useCallback(() => {
    if (trimmed === "") return
    onClose()
    onSave(trimmed)
  }, [onClose, onSave, trimmed])
  const keys = useCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    save()
  }, [save])

  return (
    <>
      <div className="flex flex-col gap-2">
        {previous === null ?
          null :
          (
            <p className="flex items-start gap-2 rounded-xl bg-bg-2 p-3 text-[13px] leading-[18px] text-fg-muted">
              <MessageSquareTextIcon aria-hidden="true" className="mt-px size-3.5 shrink-0 text-icon" />
              <span className="min-w-0 text-pretty">
                <span className="font-medium">Last note:</span> <span className="whitespace-pre-wrap">{previous}</span>
              </span>
            </p>
          )}
        <label htmlFor={fieldId} className="sr-only">Note</label>
        <Textarea
          ref={field}
          id={fieldId}
          value={text}
          onChange={write}
          onKeyDown={keys}
          maxLength={NOTE_LIMIT}
          placeholder="Add a note…"
          className="min-h-12 rounded-none bg-transparent! p-0 text-[15px] leading-5 caret-accent shadow-none! transition-none"
        />
      </div>
      <div className="flex justify-end">
        <Button variant="primary" shape="pill" size="sm" disabled={trimmed === ""} onClick={save}>Save note</Button>
      </div>
    </>
  )
}

/** The newest note under a suggestion's draft, small and muted; nothing without one. */
export function NoteLine({ note, className }: { readonly note: string | null; readonly className?: string }) {
  if (note === null) return null
  return (
    <p className={cn("flex items-start gap-2 text-[13px] leading-[18px] text-fg-muted text-pretty", className)}>
      <MessageSquareTextIcon aria-hidden="true" className="mt-px size-3.5 shrink-0 text-icon" />
      <span className="min-w-0">
        <span className="font-medium">Note for your agent:</span> <span className="whitespace-pre-wrap">{note}</span>
      </span>
    </p>
  )
}
