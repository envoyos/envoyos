import { type ComponentType, type SVGProps, useMemo } from "react"

import {
  AtSignIcon,
  ClapperboardIcon,
  FileTextIcon,
  ImageIcon,
  ListOrderedIcon,
  MessageCircleIcon,
  PenLineIcon,
  QuoteIcon
} from "lucide-react"
import { textOf } from "../../domain/suggestions/Draft.ts"
import type { SuggestionKind } from "../../domain/suggestions/Kinds.ts"
import { effectiveDraft } from "../../domain/suggestions/Lifecycle.ts"
import type { Suggestion } from "../../domain/suggestions/Suggestion.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"

type Icon = ComponentType<SVGProps<SVGSVGElement>>

const ICONS: Readonly<Record<SuggestionKind, Icon>> = {
  reply: MessageCircleIcon,
  mentionReply: AtSignIcon,
  post: PenLineIcon,
  thread: ListOrderedIcon,
  quote: QuoteIcon,
  article: FileTextIcon,
  videoIdea: ClapperboardIcon,
  visual: ImageIcon
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface ClosedRowProps {
  readonly suggestion: Suggestion
  readonly account: AccountRef
  /** How it closed, in words: "Posted", "Skipped: too salesy", "Expired". */
  readonly status: string
  /** When it closed, in words: "9:41 AM". */
  readonly time: string
  /** Undoes the close where that's allowed (a skip within the week, the owner's post); no button without it. */
  readonly onUndo?: (() => unknown) | undefined
  readonly className?: string
}

/**
 * One closed suggestion on a line, for "Recently closed": its kind, the account, the first line of the draft, how and
 * when it closed, and Undo where it is allowed.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ClosedRow({ suggestion, account, status, time, onUndo, className }: ClosedRowProps) {
  const KindIcon = ICONS[suggestion.kind]
  const line = useMemo(() => textOf(effectiveDraft(suggestion)).split("\n")[0] ?? "", [suggestion])
  return (
    <li
      data-slot="closed-row"
      className={cn("flex min-h-11 items-center gap-2.5 py-1.5 text-[14px] leading-5", className)}
    >
      <KindIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
      <AccountAvatar account={account} size="xs" className="size-5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-2.5">
        <span className="min-w-0 truncate text-fg sm:flex-1">{line}</span>
        <span className="shrink-0 truncate text-[13px] text-fg-muted sm:text-[14px]">{status}</span>
      </span>
      <span className="shrink-0 text-fg-subtle tabular">{time}</span>
      {onUndo === undefined ?
        null :
        (
          <Button size="xs" variant="ghost" onClick={onUndo} aria-label={`Undo: ${status}`} className="shrink-0">
            Undo
          </Button>
        )}
    </li>
  )
}
