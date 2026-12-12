// Adapted from calendarcn (src/components/calendar-event-item.tsx), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn
//
// calendarcn's block: a tint of the event's colour over the page with a 4px colour edge, a ghost left behind while it
// is dragged, a placeholder outline where it will land and a floating copy under the pointer. tide's blocks are posts:
// scheduled (a soft tint, draggable), posted (quieter: a fainter tint and muted text, with its outcome) and proposed
// (a dashed ghost), with the spacing warning painted live and a shake when a move is refused.

import { format } from "date-fns"
import { useAnimate, useReducedMotion } from "motion/react"
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef
} from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { cn } from "@envoyos/ui/lib/cn"
import { ease } from "@envoyos/ui/lib/motion"
import { avatarSource } from "../post/media-sources.ts"
import { minutesOfDay, timeLabel } from "./layout.ts"
import type { CalendarAccount, CalendarPost } from "./model.ts"

/** A post as a block: its time on the calendar's clock. */
export interface BlockPost extends Omit<CalendarPost, "at"> {
  readonly start: Date
}

export type BlockLook = "default" | "ghost" | "dragging"

/** The block's colours, from its account's colour: tinted so its text keeps the page's contrast. */
export const blockColors = (color: string): Record<`--${string}`, string> => ({
  "--block": color,
  "--block-tint": `color-mix(in oklab, ${color} 16%, var(--color-bg))`,
  "--block-quiet": `color-mix(in oklab, ${color} 7%, var(--color-bg))`,
  "--block-line": `color-mix(in oklab, ${color} 55%, var(--color-bg))`
})

const label = (post: BlockPost, handle: string, hourCycle: 12 | 24) => {
  const state = post.state === "posted" ?
    `posted${post.outcome ? `, ${post.outcome}` : ""}` :
    post.state === "proposed" ?
    "suggested time" :
    "scheduled"
  return `@${handle}, ${timeLabel(minutesOfDay(post.start), hourCycle)}, ${
    format(post.start, "EEEE")
  }, ${state}: ${post.text}`
}

/** An account's image on a block or a draft: 16px, its colour behind the initial until the image loads. */
export function BlockAvatar({ account }: { readonly account: CalendarAccount }) {
  return (
    <Avatar
      name={account.handle}
      color={account.color}
      size="xs"
      className="size-4 shrink-0 self-center text-[8px] shadow-[0_0_0_1px_var(--color-bg)]"
      {...(account.avatarUrl ? { src: avatarSource(account.avatarUrl, 16) } : {})}
    />
  )
}

/**
 * The block's face: tint, a thin colour edge, its account and time over two lines of its text. Shared by the block, its
 * ghost and the floating copy, which also says why its spot is amber or resists (`note`). Inside a block that can open
 * up (`group/block`), hover or keyboard focus lets the text run to five lines.
 */
export function BlockFace({
  post,
  look,
  warn = false,
  quiet = false,
  note,
  account,
  hourCycle
}: {
  readonly post: BlockPost
  /** Its account, whose image leads the time line. */
  readonly account?: CalendarAccount | undefined
  readonly look: BlockLook
  readonly warn?: boolean
  readonly quiet?: boolean
  readonly note?: string | undefined
  readonly hourCycle: 12 | 24
}) {
  const time = timeLabel(minutesOfDay(post.start), hourCycle)
  const tone = post.state === "scheduled" ? "text-fg" : "text-fg-muted"
  const aside = note !== undefined && look === "dragging" ? note : post.outcome
  return (
    <>
      {/* Solid page colour first, so a tint never shows the grid lines through it */}
      <span aria-hidden="true" className="absolute inset-0 rounded-[inherit] bg-bg" />
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-0 rounded-[inherit]",
          post.state === "scheduled" && "bg-(--block-tint)",
          post.state === "posted" && "bg-(--block-quiet)",
          post.state === "proposed" && "border border-dashed border-(--block-line)",
          warn && "bg-warning-tint shadow-[inset_0_0_0_1.5px_var(--color-warning)]",
          quiet && "bg-[repeating-linear-gradient(135deg,var(--color-hover)_0_4px,transparent_4px_8px)]"
        )}
      />
      {post.state === "proposed" ? null : (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-y-1 left-1 w-[2px] rounded-full",
            post.state === "posted" ? "bg-(--block-line)" : "bg-(--block)",
            warn && "bg-warning"
          )}
        />
      )}
      <span
        className={cn(
          "@container relative flex min-w-0 flex-col gap-0.5 pt-[5px] pr-1 pb-1 pl-2 xl:pr-2 xl:pl-3",
          look === "ghost" && "opacity-40"
        )}
      >
        <span className="flex min-w-0 items-center gap-1 overflow-hidden text-[12px] leading-4 tabular">
          {account === undefined ? null : (
            <span className="hidden @[76px]:flex">
              <BlockAvatar account={account} />
            </span>
          )}
          <span className={cn("truncate", warn ? "text-warning-fg" : "text-fg-muted")}>{time}</span>
          {aside ? <span className={cn("truncate", warn ? "text-warning-fg" : "text-fg-muted")}>{aside}</span> : null}
        </span>
        <span
          className={cn(
            "line-clamp-2 min-w-0 [overflow-wrap:anywhere] text-[13px] leading-4 font-medium",
            "group-hover/block:line-clamp-5 group-focus-visible/block:line-clamp-5",
            tone
          )}
        >
          {post.text}
        </span>
      </span>
    </>
  )
}

/** Where a block sits in its column: CSS lengths, and its stacking layer among overlapping blocks. */
export interface Place {
  readonly top: string
  readonly height: string
  readonly left: string
  readonly width: string
  readonly layer: number
}

/**
 * A post in its day column. A scheduled post picks up on press (a long press on touch); the others open on click.
 * `settled` and `refused` count drops and refusals: each change plays the settle or the shake once.
 */
export function PostBlock({
  post,
  account,
  handle,
  color,
  top,
  height,
  left,
  width,
  layer,
  ghost = false,
  warn = false,
  settled = 0,
  refused = 0,
  expandable = true,
  hourCycle,
  onPointerDown,
  onClick,
  onKeyDown
}: Place & {
  readonly post: BlockPost
  readonly account?: CalendarAccount | undefined
  readonly handle: string
  readonly color: string
  /** Left behind while the post is dragged. */
  readonly ghost?: boolean
  readonly warn?: boolean
  readonly settled?: number
  readonly refused?: number
  /** Opens up to its full text on hover and keyboard focus; off while another post is dragged over it. */
  readonly expandable?: boolean
  readonly hourCycle: 12 | 24
  readonly onPointerDown: (event: PointerEvent<HTMLElement>, post: BlockPost) => void
  readonly onClick: (event: MouseEvent<HTMLElement>, post: BlockPost) => void
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>, post: BlockPost) => void
}) {
  const [scope, animate] = useAnimate<HTMLButtonElement>()
  const reduced = useReducedMotion()
  const style = useMemo(
    () => ({ ...blockColors(color), top, minHeight: height, left, width, zIndex: layer }),
    [color, top, height, left, width, layer]
  )
  const press = useCallback((event: PointerEvent<HTMLElement>) => onPointerDown(event, post), [onPointerDown, post])
  const click = useCallback((event: MouseEvent<HTMLElement>) => onClick(event, post), [onClick, post])
  const key = useCallback((event: KeyboardEvent<HTMLElement>) => onKeyDown(event, post), [onKeyDown, post])

  useEffect(() => {
    if (settled === 0 || reduced || !scope.current) return
    void animate(scope.current, { scale: [1.03, 1] }, { duration: 0.35, ease: ease.overshoot })
  }, [settled, reduced, animate, scope])

  useEffect(() => {
    if (refused === 0 || reduced || !scope.current) return
    void animate(scope.current, { x: [0, 5, -5, 3, 0] }, { duration: 0.32, ease: ease.inOut })
  }, [refused, reduced, animate, scope])

  return (
    <button
      ref={scope}
      type="button"
      tabIndex={ghost ? -1 : 0}
      aria-hidden={ghost || undefined}
      aria-label={label(post, handle, hourCycle)}
      data-post-id={ghost ? undefined : post.id}
      onPointerDown={press}
      onClick={click}
      onKeyDown={key}
      className={cn(
        "absolute block overflow-hidden rounded-[6px] p-0 text-left outline-none select-none focus-ring",
        post.state === "scheduled" && !ghost ? "cursor-grab touch-manipulation" : "cursor-default",
        ghost && "pointer-events-none",
        // Opened up, it rises over its neighbours with a shadow so its edge reads against the blocks below.
        expandable && !ghost && "group/block hover:z-40! hover:shadow-raised focus-visible:z-40!"
      )}
      style={style}
    >
      <BlockFace post={post} look={ghost ? "ghost" : "default"} warn={warn} account={account} hourCycle={hourCycle} />
    </button>
  )
}

/**
 * Where a dragged post will land: an outline in its colour, amber when the spot breaks a limit. A post placed from the
 * keyboard has no copy under a pointer, so its face is drawn inside (`children`), and the spot scrolls into view.
 */
export function DropPlaceholder({
  color,
  top,
  height,
  width,
  warn,
  children
}: {
  readonly color: string
  readonly top: string
  readonly height: number
  readonly width: string
  readonly warn: boolean
  readonly children?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const style = useMemo(() => ({ ...blockColors(color), top, height, left: 0, width }), [color, top, height, width])
  const placing = children !== undefined
  const shownAt = useRef<string | null>(null)
  useEffect(() => {
    if (!placing || shownAt.current === top) return
    shownAt.current = top
    ref.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" })
  })
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-20 overflow-hidden rounded-[6px] border-2 border-(--block-line) bg-(--block-tint)/60",
        warn && "border-warning bg-warning-tint",
        placing && "scroll-my-12"
      )}
      style={style}
    >
      {children}
    </div>
  )
}
