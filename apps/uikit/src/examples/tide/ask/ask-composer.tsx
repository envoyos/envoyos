import { type ClipboardEvent, type FormEvent, type KeyboardEvent, useCallback, useId, useState } from "react"

import { ArrowUpIcon, SquareIcon } from "lucide-react"
import { MAX_MESSAGE_LENGTH } from "../../domain/ask/Conversation.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { Textarea } from "@envoyos/ui/textarea"

// The count shows once a message nears the limit.
const COUNT_FROM = MAX_MESSAGE_LENGTH - 400
const COUNT = new Intl.NumberFormat("en")
const NO_FOLLOW_UPS: ReadonlyArray<string> = []

export interface AskComposerProps {
  /** A turn is streaming: Send gives way to Stop. */
  readonly running: boolean
  readonly onSend: (text: string) => unknown
  readonly onStop: () => unknown
  /** Quick follow-ups, as chips above the field: "Shorter", "As a thread". */
  readonly followUps?: ReadonlyArray<string>
  readonly onFollowUp?: (label: string) => unknown
  /** Sees a paste first: call `preventDefault` to take it (a link or an image that becomes the subject). */
  readonly onPaste?: (event: ClipboardEvent<HTMLTextAreaElement>) => void
  readonly placeholder?: string
  readonly className?: string
}

/**
 * Where you write to Ask tide: quick follow-ups as chips, then a field that grows with what you write (up to 4,000
 * characters, counted near the end) and Send, or Stop while a turn streams. ⌘↩ or Ctrl+↩ sends.
 */
export function AskComposer({
  running,
  onSend,
  onStop,
  followUps = NO_FOLLOW_UPS,
  onFollowUp,
  onPaste,
  placeholder = "Ask, or paste a link or screenshot",
  className
}: AskComposerProps) {
  const [text, setText] = useState("")
  const counter = useId()
  const trimmed = text.trim()
  const over = text.length > MAX_MESSAGE_LENGTH
  const sendable = !running && trimmed !== "" && !over

  const send = useCallback((event?: FormEvent) => {
    event?.preventDefault()
    if (!sendable) return
    onSend(trimmed)
    setText("")
  }, [onSend, sendable, trimmed])
  const keyDown = useCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) send(event)
  }, [send])
  const change = useCallback((event: FormEvent<HTMLTextAreaElement>) => setText(event.currentTarget.value), [])

  return (
    <form onSubmit={send} className={cn("flex flex-col gap-2", className)}>
      {followUps.length === 0 || onFollowUp === undefined ?
        null :
        (
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {followUps.map((label) => <FollowUp key={label} label={label} disabled={running} onPick={onFollowUp} />)}
          </div>
        )}
      <div className="flex items-end gap-2 rounded-3xl bg-field p-2 ps-4 focus-within:ring-1 focus-within:ring-accent">
        <Textarea
          aria-label="Message to Ask tide"
          aria-describedby={text.length >= COUNT_FROM ? counter : undefined}
          aria-invalid={over || undefined}
          value={text}
          onChange={change}
          onKeyDown={keyDown}
          {...(onPaste === undefined ? {} : { onPaste })}
          placeholder={placeholder}
          rows={1}
          className="max-h-[min(25dvh,12rem)] min-h-8 min-w-0 flex-1 resize-none bg-transparent! px-0 py-1 text-[15px] leading-6 shadow-none!"
        />
        {running ?
          (
            <Button type="button" variant="secondary" size="icon-sm" shape="pill" aria-label="Stop" onClick={onStop}>
              <SquareIcon aria-hidden="true" className="fill-current" />
            </Button>
          ) :
          (
            <Button type="submit" size="icon-sm" shape="pill" aria-label="Send" disabled={!sendable}>
              <ArrowUpIcon aria-hidden="true" />
            </Button>
          )}
      </div>
      {text.length < COUNT_FROM ? null : (
        <p
          id={counter}
          className={cn("px-3.5 text-[12px] leading-4 tabular", over ? "text-danger-fg" : "text-fg-muted")}
        >
          {over ?
            `${COUNT.format(text.length - MAX_MESSAGE_LENGTH)} characters over the limit. Make it shorter to send.` :
            `${COUNT.format(MAX_MESSAGE_LENGTH - text.length)} characters left.`}
        </p>
      )}
    </form>
  )
}

function FollowUp({ label, disabled, onPick }: {
  readonly label: string
  readonly disabled: boolean
  readonly onPick: (label: string) => unknown
}) {
  const pick = useCallback(() => onPick(label), [label, onPick])
  return (
    <Button type="button" variant="outline" size="xs" shape="pill" disabled={disabled} onClick={pick}>
      {label}
    </Button>
  )
}
