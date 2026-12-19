/**
 * The recipient can send a standalone message or comment on an approved revision.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { MessageSquareIcon, Send } from "@envoyos/ui/icons"
import { Textarea } from "@envoyos/ui/textarea"
import { useState } from "react"

const limit = 4096

/** @internal */
export function Composer({ mode }: { mode: "comment" | "upload" }) {
  const [length, setLength] = useState(0)
  const comment = mode === "comment"
  const field = comment ? "feedback" : "content"

  return (
    <form
      hidden
      id={mode}
      onReset={() => setLength(0)}
      className={comment
        ? "grid gap-3 border-t border-hairline bg-bg-2/50 p-5 sm:px-8 sm:py-6"
        : "grid gap-4 p-5 sm:p-7"}
    >
      {comment ?
        (
          <label htmlFor={field} className="flex items-center gap-2 font-medium">
            <MessageSquareIcon size={16} className="text-fg-muted" />Comment for the owner
          </label>
        ) :
        <h1 tabIndex={-1} className="share-title">Send text</h1>}
      <Textarea
        id={field}
        aria-label={comment ? undefined : "Text to send"}
        autoComplete="off"
        maxLength={limit}
        onChange={(event) => setLength(event.currentTarget.value.length)}
        placeholder={comment ? "Write your feedback…" : "Write a message for the owner…"}
        className={comment ? "min-h-24 bg-bg" : "min-h-40 bg-bg"}
        required
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-fg-muted tabular-nums">{length.toLocaleString()} / {limit.toLocaleString()}</span>
        <Button type="submit" shape="rounded" size="lg" disabled={!length} className="h-9">
          <Send />
          {comment ? "Send comment" : "Send text"}
        </Button>
      </div>
    </form>
  )
}
