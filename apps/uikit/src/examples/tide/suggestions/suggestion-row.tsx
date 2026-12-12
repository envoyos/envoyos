import { type ComponentType, type ReactNode, type SVGProps, useMemo } from "react"

import {
  AtSignIcon,
  ClapperboardIcon,
  FileTextIcon,
  ImageIcon,
  LightbulbIcon,
  ListOrderedIcon,
  MessageCircleIcon,
  PenLineIcon,
  QuoteIcon
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import type { PostCard as PostCardData } from "../../domain/library/PostCard.ts"
import { textOf } from "../../domain/suggestions/Draft.ts"
import { isOriginal, type SuggestionKind } from "../../domain/suggestions/Kinds.ts"
import { effectiveDraft } from "../../domain/suggestions/Lifecycle.ts"
import type { Suggestion } from "../../domain/suggestions/Suggestion.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { ease } from "@envoyos/ui/lib/motion"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"
import { ReplyBody } from "../replies/reply-row.tsx"
import { composeUrl } from "./compose-url.ts"
import type { PreviewImage } from "./draft-preview.tsx"
import { Expiry } from "./expiry.tsx"
import { NoteLine } from "./note-dialog.tsx"
import { OriginalBody } from "./original-row.tsx"
import { type RowActionHandlers, RowActions } from "./row-actions.tsx"

type Icon = ComponentType<SVGProps<SVGSVGElement>>

const KIND: Readonly<Record<SuggestionKind, { readonly icon: Icon; readonly words: string }>> = {
  reply: { icon: MessageCircleIcon, words: "Reply" },
  mentionReply: { icon: AtSignIcon, words: "Reply to a mention" },
  post: { icon: PenLineIcon, words: "Post" },
  thread: { icon: ListOrderedIcon, words: "Thread" },
  quote: { icon: QuoteIcon, words: "Quote" },
  article: { icon: FileTextIcon, words: "Article" },
  videoIdea: { icon: ClapperboardIcon, words: "Video idea" },
  visual: { icon: ImageIcon, words: "Visual" }
}

const PRIORITY: Readonly<Record<Suggestion["priority"], string | null>> = { now: "Now", today: "Today", week: null }

/** How a row left its list: done (slides on), skipped (slides back), or gone elsewhere. */
export type RowOutcome = "done" | "skipped" | null

const leave = (outcome: RowOutcome) => ({
  opacity: 0,
  x: outcome === "done" ? 32 : outcome === "skipped" ? -32 : 0,
  height: 0,
  transition: {
    opacity: { duration: 0.18, ease: ease.quickOut },
    x: { duration: 0.22, ease: ease.quickOut },
    height: { duration: 0.24, delay: 0.1, ease: ease.quickOut }
  }
})
const FADE = { opacity: 0, transition: { duration: 0.15 } }
const NO_IMAGES: ReadonlyArray<PreviewImage> = []
const WITHDRAWN = { why: "your agent took it back" }

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface SuggestionRowProps {
  readonly suggestion: Suggestion
  readonly account: AccountRef
  /** The post a reply, mention reply or quote answers; `null` when tide never saw it. */
  readonly target: PostCardData | null
  /** The draft's images; an empty `url` keeps an image's place while its link loads. */
  readonly images?: ReadonlyArray<PreviewImage>
  readonly timeZone?: string
  readonly now?: Date
  /** The moves this row offers; a missing one hides its item. */
  readonly actions: RowActionHandlers
  /** Shows single-key hints in the menu, for a list that binds them. */
  readonly shortcuts?: boolean
  /** `full` in lists, `compact` in sheets and Ask (no target post, one line of why). */
  readonly density?: "full" | "compact"
  /** The editor, while the draft is edited in place; it takes the draft's place. */
  readonly editor?: ReactNode
  /** Which way the row leaves its list, set just before a move takes it out. */
  readonly leaving?: RowOutcome
  /** What counts down at the end of the first line instead of the expiry: a reply window's countdown. */
  readonly timer?: ReactNode
  readonly className?: string
}

/**
 * One suggestion as X draws a post in a timeline, whatever its kind: a reply or mention reply under the post it
 * answers, anything else as the post it will be. Its first line says what it is, for which account, how soon (Now,
 * Today) and how long it stays worth posting; then the draft (the owner's version first, the agent's a tap away), why
 * the agent suggests it, and the newest note. Its moves sit in the menu at the top end, as X's caret. The root carries
 * `data-card` and the menu `data-action` targets, so a list's single keys reach them. Inside `AnimatePresence` a row
 * rises into place, and leaves the way its `leaving` says.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function SuggestionRow({
  suggestion,
  account,
  target,
  images = NO_IMAGES,
  now,
  actions,
  shortcuts = false,
  density = "full",
  editor,
  leaving = null,
  timer,
  className
}: SuggestionRowProps) {
  const reduced = useReducedMotion() ?? false
  const kind = KIND[suggestion.kind]
  const KindIcon = kind.icon
  const priority = PRIORITY[suggestion.priority]
  const text = useMemo(() => textOf(effectiveDraft(suggestion)), [suggestion])
  const href = composeUrl(suggestion.kind, text, suggestion.targetPostId)
  const withdrawn = suggestion.status === "withdrawn" ? WITHDRAWN : undefined
  const label = suggestion.kind === "reply" && target?.author != null
    ? `A reply to @${target.author.handle} for @${account.handle}`
    : `${kind.words} for @${account.handle}`

  return (
    <motion.article
      initial={false}
      exit={reduced ? FADE : leave(leaving)}
      data-slot="suggestion-row"
      data-card={suggestion.id}
      data-kind={suggestion.kind}
      tabIndex={-1}
      aria-label={label}
      className={cn(
        "scroll-mt-20 scroll-mb-28 overflow-hidden shadow-[inset_0_-1px_0_var(--color-divider)] outline-none",
        "focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-fg",
        className
      )}
    >
      <div className="relative flex flex-col gap-2 px-4 pt-3 pb-3">
        <RowActions
          text={text}
          href={href}
          status={suggestion.status}
          withdrawn={withdrawn}
          shortcuts={shortcuts}
          className="absolute end-2 top-1.5"
          {...actions}
        />
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pe-10 text-[13px] leading-[18px] font-medium text-fg-muted">
          <span className="inline-flex items-center gap-1.5">
            <KindIcon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />
            {kind.words}
          </span>
          <span className="flex min-w-0 shrink items-center gap-1 font-normal">
            <AccountAvatar account={account} size="xs" className="size-4" />
            <span className="truncate">@{account.handle}</span>
          </span>
          {priority === null ? null : <span className="shrink-0 text-fg">{priority}</span>}
          {suggestion.yourDraft === null ? null : <span className="shrink-0 font-normal text-fg-subtle">Edited</span>}
          {timer ?? (
            <Expiry
              expiresAt={suggestion.expiresAt}
              from={suggestion.suggestedAt ?? suggestion.createdAt}
              className="ms-auto"
            />
          )}
        </p>

        {isOriginal(suggestion.kind) ?
          (
            <OriginalBody
              suggestion={suggestion}
              account={account}
              target={target}
              images={images}
              density={density}
              editor={editor}
            />
          ) :
          (
            <ReplyBody
              suggestion={suggestion}
              account={account}
              target={target}
              density={density}
              editor={editor}
              now={now}
            />
          )}

        {!isOriginal(suggestion.kind) || suggestion.why === null ?
          null :
          (
            <p className="flex items-start gap-2 text-[13px] leading-[18px] text-fg-muted text-pretty">
              <LightbulbIcon aria-hidden="true" className="mt-px size-3.5 shrink-0 text-icon" />
              {/* Clamped inside the flex row: a clamp on the row itself drops the icon onto a line of its own. */}
              <span className={cn("min-w-0", density === "compact" && "line-clamp-1")}>{suggestion.why}</span>
            </p>
          )}
        <NoteLine note={suggestion.lastNote} />
      </div>
    </motion.article>
  )
}
