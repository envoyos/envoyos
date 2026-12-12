import { useCallback } from "react"

import {
  ArchiveIcon,
  CheckIcon,
  LightbulbIcon,
  ListOrderedIcon,
  type LucideIcon,
  MessageCircleIcon,
  PencilIcon,
  QuoteIcon,
  SquareArrowOutUpRightIcon,
  SquarePenIcon
} from "lucide-react"
import { type Angle, type AngleKind, draftOfAngle } from "../../domain/ask/Angles.ts"
import type { Draft } from "../../domain/suggestions/Draft.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import type { AccountRef } from "../account-avatar.tsx"
import { DraftPreview } from "../suggestions/draft-preview.tsx"

const KINDS: Readonly<Record<AngleKind, { readonly words: string; readonly icon: LucideIcon }>> = {
  reply: { words: "Reply", icon: MessageCircleIcon },
  quote: { words: "Quote", icon: QuoteIcon },
  post: { words: "Post", icon: SquarePenIcon },
  thread: { words: "Thread", icon: ListOrderedIcon }
}

/** A reply reads as the post it will be: its text, by the account that posts it. */
const shownDraft = (angle: Angle): Draft =>
  angle.kind === "reply" ? { kind: "post", text: angle.text } : draftOfAngle(angle)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface AngleCardProps {
  readonly angle: Angle
  /** The account that would post it. */
  readonly account: AccountRef
  /** Use: keeps it and opens X with the text. */
  readonly onUse: (angle: Angle) => unknown
  /** Keep: keeps it as a suggestion, for later. Without it there is no Keep, and `keepNote` says why. */
  readonly onKeep?: (angle: Angle) => unknown
  /** Why it can't be kept, under the buttons when there is no `onKeep`. */
  readonly keepNote?: string
  /** Edit: opens the editor; saving keeps the owner's version. Without it there is no Edit. */
  readonly onEdit?: (angle: Angle) => unknown
  /** Kept already: Keep reads "Kept" and waits. */
  readonly kept?: boolean
  /** The owner's own version, once edited and kept. */
  readonly edited?: Draft | null
  /** A move is on its way: the buttons wait. */
  readonly busy?: boolean
  /** `compact`: tighter, for the extension's panel beside X's timeline. */
  readonly size?: "default" | "compact"
  readonly className?: string
}

/**
 * One way to answer a post, as Ask shows it: what kind it is, the draft as it will look on X (the owner's edit first),
 * one line on why it works, and Use (open X with it), Keep (for later) and Edit. Without Keep, `keepNote` says why.
 * Nothing here posts.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function AngleCard({
  angle,
  account,
  onUse,
  onKeep,
  keepNote,
  onEdit,
  kept = false,
  edited = null,
  busy = false,
  size = "default",
  className
}: AngleCardProps) {
  const kind = KINDS[angle.kind]
  const KindIcon = kind.icon
  const use = useCallback(() => onUse(angle), [angle, onUse])
  const keep = useCallback(() => onKeep?.(angle), [angle, onKeep])
  const edit = useCallback(() => onEdit?.(angle), [angle, onEdit])

  return (
    <article
      data-slot="angle-card"
      data-kept={kept || undefined}
      aria-label={`${kind.words} for @${account.handle}`}
      className={cn(
        "flex flex-col rounded-[14px] bg-bg shadow-card dark:bg-bg-2",
        size === "compact" ? "gap-2.5 p-3" : "gap-3 p-4",
        className
      )}
    >
      <p className="flex min-w-0 items-center gap-2 text-[13px] leading-[18px] font-medium text-fg-muted">
        <KindIcon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />
        {kind.words}
      </p>
      <DraftPreview kind={angle.kind} account={account} draft={shownDraft(angle)} yourDraft={edited} />
      <p className="flex items-start gap-2 text-[13px] leading-[18px] text-fg-muted text-pretty">
        <LightbulbIcon aria-hidden="true" className="mt-px size-3.5 shrink-0 text-icon" />
        {angle.why}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={use} disabled={busy}>
          <SquareArrowOutUpRightIcon aria-hidden="true" />
          Use
        </Button>
        {onKeep === undefined ? null : (
          <Button variant="outline" size="sm" onClick={keep} disabled={busy || kept}>
            {kept ? <CheckIcon aria-hidden="true" /> : <ArchiveIcon aria-hidden="true" />}
            {kept ? "Kept" : "Keep"}
          </Button>
        )}
        {onEdit === undefined ? null : (
          <Button variant="ghost" size="sm" onClick={edit} disabled={busy}>
            <PencilIcon aria-hidden="true" />
            Edit
          </Button>
        )}
      </div>
      {onKeep === undefined && keepNote !== undefined ?
        <p className="text-[13px] leading-[18px] text-fg-muted text-pretty">{keepNote}</p> :
        null}
    </article>
  )
}
