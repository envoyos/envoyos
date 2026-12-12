import { type ChangeEvent, type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react"

import { CheckIcon, PlusIcon } from "lucide-react"
import type { SkipReason } from "../../domain/suggestions/Lifecycle.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { Textarea } from "@envoyos/ui/textarea"
import { FeedbackPopover, type FeedbackProps } from "./feedback-popover.tsx"

/**
 * Why a suggestion can be skipped, in the order the dialog offers them, as it words each.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const SKIP_REASONS: ReadonlyArray<readonly [SkipReason, string]> = [
  ["notMyVoice", "Not my voice"],
  ["wrongTopic", "Wrong topic"],
  ["wrongPerson", "Wrong person"],
  ["tooLate", "Too late"],
  ["alreadyDone", "Already done"],
  ["tooSalesy", "Too salesy"],
  ["tooLong", "Too long"],
  ["factuallyWrong", "Factually wrong"],
  ["notNow", "Not now"],
  ["other", "Other"]
]

/** The most the user's own words on why can hold: what the server keeps. */
const WHY_LIMIT = 2000

/**
 * Why the user skipped a suggestion: the reasons picked (none for a quick skip) and their own words, if any.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface SkipFeedback {
  readonly reasons: ReadonlyArray<SkipReason>
  readonly note?: string
}

function ReasonChip({ reason, label, picked, onToggle }: {
  readonly reason: SkipReason
  readonly label: string
  readonly picked: boolean
  readonly onToggle: (reason: SkipReason) => void
}) {
  const toggle = useCallback(() => onToggle(reason), [onToggle, reason])
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={toggle}
      className={cn(
        "inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[13px] leading-5 font-medium outline-none focus-ring",
        "transition-[background-color,box-shadow,color,scale] duration-150 ease-snappy active:scale-[.97] motion-reduce:transition-none",
        picked ?
          "bg-accent-100 text-accent-700 shadow-[inset_0_0_0_1.5px_var(--color-accent)]" :
          "text-fg shadow-[inset_0_0_0_1px_var(--color-border-strong)] hover:bg-hover"
      )}
    >
      {/* A plus turns to a check, in the same room, so a chip never changes width as it's picked. */}
      {picked ?
        <CheckIcon aria-hidden="true" strokeWidth={2.5} className="-ms-1 size-3.5" /> :
        <PlusIcon aria-hidden="true" strokeWidth={2.25} className="-ms-1 size-3.5 text-icon" />}
      {label}
    </button>
  )
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface SkipDialogProps extends FeedbackProps {
  /** Skips it with what was picked and written. */
  readonly onSkip: (feedback: SkipFeedback) => unknown
  /** "Skip this reply", "Skip this post". */
  readonly title?: string
}

/**
 * Skip, with why: the reasons as chips to pick any of, and a field to tell the agent in the user's own words. Nothing
 * picked is a quick skip. The agent reads all of it before it proposes again. Anchored to the row; ⌘↩ skips from the field.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function SkipDialog({ open, onOpenChange, anchor, ...props }: SkipDialogProps) {
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  // The content leaves the page while closed, so each opening starts afresh.
  return (
    <FeedbackPopover
      open={open}
      anchor={anchor}
      onOpenChange={onOpenChange}
      title={props.title ?? "Skip this suggestion"}
    >
      <SkipBody {...props} onClose={close} />
    </FeedbackPopover>
  )
}

function SkipBody({ onSkip, onClose }: {
  readonly onSkip: SkipDialogProps["onSkip"]
  readonly onClose: () => void
}) {
  const [picked, setPicked] = useState<ReadonlyArray<SkipReason>>([])
  const [why, setWhy] = useState("")
  const whyId = useId()
  const chips = useRef<HTMLFieldSetElement>(null)
  useEffect(() => chips.current?.querySelector("button")?.focus(), [])

  const toggle = useCallback((reason: SkipReason) => {
    setPicked((current) => current.includes(reason) ? current.filter((each) => each !== reason) : [...current, reason])
  }, [])
  const write = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => setWhy(event.target.value), [])
  const skip = useCallback(() => {
    const note = why.trim()
    // Kept in the order the chips show, whatever order they were picked in.
    const reasons = SKIP_REASONS.flatMap(([reason]) => picked.includes(reason) ? [reason] : [])
    onClose()
    onSkip(note === "" ? { reasons } : { reasons, note })
  }, [onClose, onSkip, picked, why])
  const keys = useCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    skip()
  }, [skip])

  return (
    <>
      <div className="flex flex-col gap-3">
        <fieldset ref={chips} className="flex min-w-0 flex-wrap gap-1.5">
          <legend className="sr-only">Reasons</legend>
          {SKIP_REASONS.map(([reason, label]) => (
            <ReasonChip
              key={reason}
              reason={reason}
              label={label}
              picked={picked.includes(reason)}
              onToggle={toggle}
            />
          ))}
        </fieldset>
        <div className="flex flex-col gap-2">
          <label htmlFor={whyId} className="sr-only">
            Tell the agent why
          </label>
          <Textarea
            id={whyId}
            value={why}
            onChange={write}
            onKeyDown={keys}
            maxLength={WHY_LIMIT}
            placeholder="Add a reason (optional)…"
            className="min-h-12 rounded-none bg-transparent! p-0 text-[15px] leading-5 caret-accent shadow-none! transition-none"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button variant="primary" shape="pill" size="sm" onClick={skip}>Skip</Button>
      </div>
    </>
  )
}
