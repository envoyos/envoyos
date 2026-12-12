import { createElement } from "react"

import { renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import {
  BookmarkIcon,
  EyeIcon,
  HeartIcon,
  type LucideIcon,
  MessageCircleIcon,
  MousePointerClickIcon,
  PenLineIcon,
  PlayIcon,
  Repeat2Icon,
  SearchIcon,
  UserMinusIcon,
  UserPlusIcon
} from "lucide-react"
import type { ActivityItem } from "../../domain/activity/Activity.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"
import { activityDetail, activityTitle } from "./activity-words.ts"

const ACTION_ICONS: Partial<Record<Extract<ActivityItem, { kind: "action" }>["action"], LucideIcon>> = {
  post: PenLineIcon,
  reply: MessageCircleIcon,
  quote: Repeat2Icon,
  like: HeartIcon,
  repost: Repeat2Icon,
  bookmark: BookmarkIcon,
  follow: UserPlusIcon,
  unfollow: UserMinusIcon
}

const iconOf = (item: ActivityItem): LucideIcon => {
  switch (item.kind) {
    case "action":
      return ACTION_ICONS[item.action] ?? MousePointerClickIcon
    case "read":
      return EyeIcon
    case "click":
      return MousePointerClickIcon
    case "search":
      return SearchIcon
    case "video":
      return PlayIcon
  }
}

// What the user made on X stands out from what they only looked at.
const made = (item: ActivityItem) =>
  item.kind === "action" && (item.action === "post" || item.action === "reply" || item.action === "quote")

/**
 * One thing done on X, for a timeline list (`<ul>`): what, in a sentence; the post's opening words or how long it
 * took; and when. With `account`, its avatar marks which account did it. With `link` (a router's `<Link>`), the whole
 * row opens what it is about: the post in tide.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ActivityRow({
  item,
  account,
  link,
  className
}: {
  readonly item: ActivityItem
  readonly account?: AccountRef
  readonly link?: RenderProp
  readonly className?: string
}) {
  const at = DateTime.toDate(item.at)
  const detail = activityDetail(item)
  const post = "post" in item ? item.post?.post ?? null : null
  const quote = item.kind === "action" && item.text !== null ? item.text : post?.text ?? null

  return (
    <li
      data-slot="activity-row"
      data-kind={item.kind}
      className={cn(
        "relative grid grid-cols-[32px_minmax(0,1fr)_auto] items-start gap-3 py-3",
        link !== undefined &&
          "rounded-[8px] has-[a[data-slot=activity-open]:focus-visible]:shadow-focus [&>*:not(a)]:pointer-events-none [&>*:not(a)]:relative",
        className
      )}
    >
      {link === undefined ? null : renderElement("a", {
        "data-slot": "activity-open",
        "aria-label": `Open: ${activityTitle(item)}`,
        className: "absolute -inset-x-2 inset-y-0 rounded-[8px] outline-none hover:bg-bg-3/50"
      }, link)}
      <span
        className={cn(
          "relative grid size-8 place-items-center rounded-[10px]",
          made(item) ? "bg-accent-100 text-accent-700 dark:text-accent" : "bg-bg-3 text-icon-strong"
        )}
      >
        {createElement(iconOf(item), { "aria-hidden": true, className: "size-4", strokeWidth: 2 })}
        {account === undefined ? null : (
          <AccountAvatar
            account={account}
            size="xs"
            className="absolute -end-1.5 -bottom-1.5 size-4 text-[8px] ring-2 ring-(--surface,var(--color-bg))"
          />
        )}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-[14px] leading-5 font-medium text-fg [overflow-wrap:anywhere]">
          {activityTitle(item)}
          {account === undefined ? null : <span className="sr-only">{`, as @${account.handle}`}</span>}
        </p>
        {quote === null ? null : <p className="truncate text-[13px] leading-[18px] text-fg-muted">{quote}</p>}
        {detail === null ? null : <p className="text-[13px] leading-[18px] text-fg-muted tabular">{detail}</p>}
      </div>
      <time dateTime={at.toISOString()} className="pt-px text-[13px] leading-5 whitespace-nowrap text-fg-muted tabular">
        {format(at, "HH:mm")}
      </time>
    </li>
  )
}
