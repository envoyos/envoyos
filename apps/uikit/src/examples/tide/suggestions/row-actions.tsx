import { type ReactNode, useCallback } from "react"

import { mergeProps } from "@ui-sdk/react/primitive"
import {
  ArchiveIcon,
  BanIcon,
  CalendarClockIcon,
  CalendarXIcon,
  CheckIcon,
  CopyIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  MessageSquareTextIcon,
  PencilIcon,
  SparklesIcon,
  SquareArrowOutUpRightIcon,
  XIcon
} from "lucide-react"
import { useCopyToClipboard } from "usehooks-ts"
import type { SuggestionStatus } from "../../domain/suggestions/Lifecycle.ts"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { useHaptics } from "@envoyos/ui/haptics"
import { cn } from "@envoyos/ui/lib/cn"
import { toast } from "@envoyos/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

// X's caret on a post: a quiet round icon button that takes the accent on hover.
const QUIET_ROUND = "rounded-full text-fg-muted hover:bg-accent-100 hover:text-accent-700 data-open:text-accent-700"

const OPEN_ICON = <ExternalLinkIcon />
const USE_ICON = <SquareArrowOutUpRightIcon />
const SCHEDULE_ICON = <CalendarClockIcon />
const UNSCHEDULE_ICON = <CalendarXIcon />
const KEEP_ICON = <ArchiveIcon />
const POSTED_ICON = <CheckIcon />
const EDIT_ICON = <PencilIcon />
const NOTE_ICON = <MessageSquareTextIcon />
const COPY_ICON = <CopyIcon />
const SKIP_ICON = <XIcon />
const WITHDRAWN_ICON = <BanIcon />
const ASK_ICON = <SparklesIcon />

/** The moves a row offers; a missing one hides its item. */
export interface RowActionHandlers {
  readonly menuRef?: (button: HTMLButtonElement | null) => void
  readonly onKeep?: (() => unknown) | undefined
  /** Opens the schedule dialog. */
  readonly onSchedule?: (() => void) | undefined
  readonly onUnschedule?: (() => unknown) | undefined
  /** "I posted it". */
  readonly onPosted?: (() => unknown) | undefined
  /** Opens the editor. */
  readonly onEdit?: (() => void) | undefined
  /** Opens the note dialog. */
  readonly onNote?: (() => void) | undefined
  /** Opens the skip dialog. */
  readonly onSkip?: (() => void) | undefined
  /** Fills X's composer through the extension; hidden until the extension offers it. */
  readonly onUseInX?: (() => unknown) | undefined
  /** Opens Ask tide about the post it answers. */
  readonly onAsk?: (() => unknown) | undefined
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface RowActionsProps extends RowActionHandlers {
  /** What Copy text copies: the effective draft. */
  readonly text: string
  /** Open in X: the post it answers, or X's composer with the text. */
  readonly href: string
  readonly status: SuggestionStatus
  /** Set when its author took it back: the menu says why and offers only Open and Copy. */
  readonly withdrawn?: { readonly why: string } | undefined
  /** Shows keyboard shortcuts beside the items, for a list that binds them. */
  readonly shortcuts?: boolean
  readonly className?: string
}

/** A handler when its move is offered, else nothing. */
function offeredOnly<F>(allowed: ReadonlyArray<Move>, move: Move, handler: F | undefined): F | undefined {
  return allowed.includes(move) ? handler : undefined
}

type Move = "keep" | "schedule" | "unschedule" | "posted" | "edit" | "note" | "skip"

/** Which moves a status allows: everything while proposed; no Keep once kept; Unschedule for Schedule once scheduled. */
const MOVES: Readonly<Record<SuggestionStatus, ReadonlyArray<Move>>> = {
  proposed: ["schedule", "keep", "posted", "edit", "note", "skip"],
  kept: ["schedule", "posted", "edit", "note", "skip"],
  scheduled: ["unschedule", "posted", "edit", "note", "skip"],
  posted: [],
  skipped: [],
  expired: [],
  withdrawn: []
}

/** A hidden button a list's key presses; nothing without its handler. */
function KeyTarget({ action, onPress, children }: {
  readonly action: string
  readonly onPress: (() => unknown) | undefined
  readonly children: ReactNode
}) {
  const press = useCallback(() => void onPress?.(), [onPress])
  if (onPress === undefined) return null
  return <button type="button" tabIndex={-1} onClick={press} data-action={action}>{children}</button>
}

/**
 * A suggestion's actions where X keeps a post's caret: ⋯ opens a menu of Open in X, Use in X (with the extension), Ask
 * tide about the post it answers, Schedule… or Unschedule, Keep, I posted it, Edit, Note, Copy text and Skip…, as far
 * as its status allows them; a closed one offers Open and Copy, a withdrawn one says why. For a list's single keys, hidden targets carry
 * `data-action` (`open`, `schedule`, `unschedule`, `keep`, `done`, `edit`, `note`, `skip`).
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function RowActions({
  text,
  href,
  status,
  withdrawn,
  shortcuts = false,
  className,
  ...handlers
}: RowActionsProps) {
  const [, copyText] = useCopyToClipboard()
  const haptic = useHaptics()
  const allowed = withdrawn === undefined ? MOVES[status] : []

  const onKeep = offeredOnly(allowed, "keep", handlers.onKeep)
  const onSchedule = offeredOnly(allowed, "schedule", handlers.onSchedule)
  const onUnschedule = offeredOnly(allowed, "unschedule", handlers.onUnschedule)
  const onPosted = offeredOnly(allowed, "posted", handlers.onPosted)
  const onEdit = offeredOnly(allowed, "edit", handlers.onEdit)
  const onNote = offeredOnly(allowed, "note", handlers.onNote)
  const onSkip = offeredOnly(allowed, "skip", handlers.onSkip)
  const onUseInX = allowed.length === 0 ? undefined : handlers.onUseInX

  // Not awaited: a clipboard that never answers (an unfocused tab) would hold the menu.
  const copy = useCallback(() => {
    void copyText(text).then((copied) => {
      if (copied) {
        haptic("success")
        toast.success({ title: "Text copied" })
      } else toast.error({ title: "Couldn’t copy text" })
    })
  }, [copyText, haptic, text])
  const open = useCallback(() => window.open(href, "_blank", "noopener,noreferrer"), [href])
  const posted = useCallback(() => {
    haptic("success")
    return onPosted?.()
  }, [haptic, onPosted])
  const keep = useCallback(() => onKeep?.(), [onKeep])
  const unschedule = useCallback(() => onUnschedule?.(), [onUnschedule])
  const useInX = useCallback(() => onUseInX?.(), [onUseInX])
  const { onAsk, menuRef } = handlers
  const ask = useCallback(() => onAsk?.(), [onAsk])

  const renderTrigger = useCallback(
    (part: Record<string, unknown>) => (
      <DropdownMenuTrigger
        variant="ghost"
        size="icon-sm"
        aria-label="More actions"
        {...mergeProps(part, { className: QUIET_ROUND })}
      >
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
    ),
    []
  )
  const anchor = useCallback(
    (node: HTMLDivElement | null) =>
      menuRef?.(node?.querySelector<HTMLButtonElement>("button[data-slot=menu-trigger]") ?? null),
    [menuRef]
  )
  const key = (letter: string) => shortcuts ? { shortcut: letter } : {}
  const moving = onKeep !== undefined || onPosted !== undefined || onEdit !== undefined || onNote !== undefined

  return (
    <div ref={anchor} className={cn("flex items-center", className)}>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger render={renderTrigger} />
          <TooltipContent>More</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="min-w-[240px]">
          {withdrawn === undefined ? null : (
            <>
              <DropdownMenuGroup>
                <DropdownMenuItem icon={WITHDRAWN_ICON} disabled>Withdrawn: {withdrawn.why}</DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuGroup>
            <DropdownMenuItem icon={OPEN_ICON} onSelect={open} {...key("o")}>Open in X</DropdownMenuItem>
            {onUseInX === undefined
              ? null
              : <DropdownMenuItem icon={USE_ICON} onSelect={useInX}>Use in X</DropdownMenuItem>}
            {onAsk === undefined ?
              null :
              <DropdownMenuItem icon={ASK_ICON} onSelect={ask} {...key("a")}>Ask tide about the post</DropdownMenuItem>}
            {onSchedule === undefined ?
              null :
              <DropdownMenuItem icon={SCHEDULE_ICON} onSelect={onSchedule} {...key("p")}>Schedule…</DropdownMenuItem>}
            {onUnschedule === undefined ?
              null :
              (
                <DropdownMenuItem icon={UNSCHEDULE_ICON} onSelect={unschedule} {...key("p")}>
                  Unschedule
                </DropdownMenuItem>
              )}
          </DropdownMenuGroup>
          {moving ?
            (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {onKeep === undefined ?
                    null :
                    <DropdownMenuItem icon={KEEP_ICON} onSelect={keep} {...key("l")}>Keep for later</DropdownMenuItem>}
                  {onPosted === undefined ?
                    null :
                    <DropdownMenuItem icon={POSTED_ICON} onSelect={posted} {...key("d")}>I posted it</DropdownMenuItem>}
                  {onEdit === undefined ?
                    null :
                    <DropdownMenuItem icon={EDIT_ICON} onSelect={onEdit} {...key("e")}>Edit</DropdownMenuItem>}
                  {onNote === undefined ?
                    null :
                    (
                      <DropdownMenuItem icon={NOTE_ICON} onSelect={onNote} {...key("n")}>
                        Note for your agent
                      </DropdownMenuItem>
                    )}
                </DropdownMenuGroup>
              </>
            ) :
            null}
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem icon={COPY_ICON} onSelect={copy} {...key("c")}>Copy text</DropdownMenuItem>
            {onSkip === undefined ?
              null :
              <DropdownMenuItem icon={SKIP_ICON} onSelect={onSkip} {...key("s")}>Skip…</DropdownMenuItem>}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* What a list's keys press: the menu's actions, kept out of the tab order and the accessibility tree. */}
      <span hidden>
        <a href={href} target="_blank" rel="noreferrer" tabIndex={-1} data-action="open">Open in X</a>
        <KeyTarget action="ask" onPress={onAsk}>Ask</KeyTarget>
        <KeyTarget action="copy" onPress={copy}>Copy text</KeyTarget>
        <KeyTarget action="schedule" onPress={onSchedule ?? onUnschedule}>Schedule</KeyTarget>
        <KeyTarget action="keep" onPress={onKeep}>Keep</KeyTarget>
        <KeyTarget action="done" onPress={onPosted === undefined ? undefined : posted}>I posted it</KeyTarget>
        <KeyTarget action="edit" onPress={onEdit}>Edit</KeyTarget>
        <KeyTarget action="note" onPress={onNote}>Note</KeyTarget>
        <KeyTarget action="skip" onPress={onSkip}>Skip</KeyTarget>
      </span>
    </div>
  )
}
