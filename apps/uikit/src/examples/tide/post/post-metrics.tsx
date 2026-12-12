import {
  BarChart2Icon,
  BookmarkIcon,
  HeartIcon,
  type LucideIcon,
  MessageCircleIcon,
  Repeat2Icon,
  ShareIcon
} from "lucide-react"
import type { XCounts } from "../../domain/x/XPost.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { compactCount, Figure } from "../figure.tsx"

const COUNT = new Intl.PluralRules("en")

const words = {
  replies: ["reply", "replies"],
  reposts: ["repost", "reposts"],
  likes: ["like", "likes"],
  views: ["view", "views"],
  bookmarks: ["bookmark", "bookmarks"]
} as const

const said = (value: number, [one, other]: readonly [string, string]) =>
  `${compactCount(value)} ${COUNT.select(value) === "one" ? one : other}`

function Metric({
  icon: Icon,
  value,
  label,
  row = false
}: {
  readonly icon: LucideIcon
  readonly value: number
  readonly label: readonly [string, string]
  /** In X's row: a larger icon, and a nought left out (the icon alone), as X does. */
  readonly row?: boolean
}) {
  return (
    <li className="flex min-w-0 items-center gap-1.5">
      <Icon
        aria-hidden="true"
        className={cn("shrink-0 text-icon", row ? "size-[18px]" : "size-4")}
        {...(row ? { strokeWidth: 1.75 } : {})}
      />
      <span className="sr-only">{said(value, label)}</span>
      {row && value === 0 ? null : (
        <span aria-hidden="true">
          <Figure value={value} />
        </span>
      )}
    </li>
  )
}

/**
 * A post's counts as they were last seen, digits rolling when a newer sighting changes them. `inline` sets them side
 * by side for cards; `row` spreads replies, reposts, likes and views across the post as X does, with bookmarks and a
 * link to the post on X (`href`) at the end. Nothing here acts on X.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PostMetrics({
  counts,
  layout = "inline",
  href,
  className
}: {
  readonly counts: XCounts
  readonly layout?: "inline" | "row"
  /** The post on X, for the row's share link. */
  readonly href?: string
  readonly className?: string
}) {
  if (layout === "row") {
    return (
      <div
        data-slot="post-metrics"
        className={cn("flex items-center gap-4 text-[13px] leading-4 text-fg-muted", className)}
      >
        <ul className="flex min-w-0 flex-1 items-center justify-between gap-3 sm:max-w-[420px]">
          <Metric icon={MessageCircleIcon} value={counts.replies} label={words.replies} row />
          <Metric icon={Repeat2Icon} value={counts.reposts + counts.quotes} label={words.reposts} row />
          <Metric icon={HeartIcon} value={counts.likes} label={words.likes} row />
          {counts.views === null ? null : <Metric icon={BarChart2Icon} value={counts.views} label={words.views} row />}
        </ul>
        <ul className="ms-auto flex shrink-0 items-center gap-3">
          <Metric icon={BookmarkIcon} value={counts.bookmarks} label={words.bookmarks} row />
          {href === undefined ? null : (
            <li className="flex">
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                aria-label="Open the post on X"
                className="-m-1.5 grid size-[30px] place-items-center rounded-full text-icon outline-none transition-[background-color,color] duration-150 hover:bg-accent-100 hover:text-accent focus-ring"
              >
                <ShareIcon aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
              </a>
            </li>
          )}
        </ul>
      </div>
    )
  }
  return (
    <ul className={cn("flex items-center gap-4 text-[13px] sm:gap-5 leading-4 text-fg-muted", className)}>
      <Metric icon={MessageCircleIcon} value={counts.replies} label={words.replies} />
      <Metric icon={Repeat2Icon} value={counts.reposts + counts.quotes} label={words.reposts} />
      <Metric icon={HeartIcon} value={counts.likes} label={words.likes} />
      {counts.views === null ? null : <Metric icon={BarChart2Icon} value={counts.views} label={words.views} />}
    </ul>
  )
}
