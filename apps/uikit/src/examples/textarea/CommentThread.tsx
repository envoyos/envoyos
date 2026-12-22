/**
 * Textarea example: a comment box that posts with a keyboard shortcut.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { buttonVariants } from "@envoyos/ui/button"
import { SendIcon } from "@envoyos/ui/icons"
import { Textarea } from "@envoyos/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

// The demo's clock, so the relative times read the same on every visit.
const NOW = Date.parse("2026-03-14T09:30:00Z")

const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" })

interface Comment {
  readonly id: number
  readonly name: string
  readonly text: string
  readonly at: number
}

const FIRST_COMMENTS: ReadonlyArray<Comment> = [
  {
    id: 1,
    name: "Jonah Pierce",
    text: "Can we ship the new pricing page behind a flag first?",
    at: Date.parse("2026-03-14T07:30:00Z")
  },
  {
    id: 2,
    name: "Tomás Reyes",
    text: "Yes, the flag is ready in staging.",
    at: Date.parse("2026-03-14T08:30:00Z")
  }
]

const ago = (at: number) => {
  const minutes = Math.round((at - NOW) / 60_000)

  return Math.abs(minutes) < 60 ? RELATIVE.format(minutes, "minute") : RELATIVE.format(Math.round(minutes / 60), "hour")
}

/**
 * A comment box that posts with a keyboard shortcut.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function CommentThread() {
  const [comments, setComments] = useState(FIRST_COMMENTS)
  const [draft, setDraft] = useState("")

  const empty = draft.trim() === ""

  const post = () => {
    if (empty) return

    setComments((current) => [...current, { id: current.length + 1, name: "Ana Silva", text: draft.trim(), at: NOW }])
    setDraft("")
  }

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {comments.map((comment) => (
          <li key={comment.id} className="flex gap-3">
            <Avatar name={comment.name} size="sm" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-sm">
                <span className="font-semibold text-fg">{comment.name}</span>{" "}
                <span className="text-fg-subtle">{ago(comment.at)}</span>
              </p>
              <p className="text-[15px] leading-[22px] text-pretty whitespace-pre-line text-fg">{comment.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <Textarea
        value={draft}
        onValueChange={setDraft}
        onSubmit={post}
        submitShortcut="mod+enter"
        placeholder="Write a comment"
        aria-label="Comment"
      />
      <div className="flex justify-end">
        {/* The tooltip formats the shortcut for the reader's platform. */}
        <Tooltip shortcut="mod+enter">
          <TooltipTrigger className={buttonVariants({})} disabled={empty} onClick={post}>
            <SendIcon aria-hidden="true" />
            Comment
          </TooltipTrigger>
          <TooltipContent showShortcut>Post comment</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
