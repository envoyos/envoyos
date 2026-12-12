import { renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "lucide-react"
import type { Interaction } from "../../domain/people/Person.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { unescapeText } from "../../domain/x/XPost.ts"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"

const THEIRS: Readonly<Record<string, string>> = {
  liked: "liked a post of",
  replied: "replied to",
  followed: "followed",
  quoted: "quoted",
  mentioned: "mentioned",
  reposted: "reposted",
  like: "liked a post of",
  repost: "reposted",
  follow: "followed",
  reply: "replied to",
  quote: "quoted",
  mention: "mentioned"
}

const OURS: Readonly<Record<string, string>> = {
  post: "posted about them",
  reply: "replied to them",
  quote: "quoted them",
  like: "liked their post",
  unlike: "unliked their post",
  repost: "reposted them",
  unrepost: "undid a repost of them",
  bookmark: "bookmarked their post",
  unbookmark: "removed a bookmark on their post",
  follow: "followed them",
  unfollow: "unfollowed them",
  share: "shared their post",
  notInterested: "marked their post not interested"
}

/**
 * One exchange with a person, as a sentence from where the user stands: "They replied to @maya", "@maya liked their
 * post". Unknown kinds read as plainly as they can.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const interactionSentence = (interaction: Pick<Interaction, "direction" | "kind">, handle: string): string =>
  interaction.direction === "fromThem" ?
    `They ${THEIRS[interaction.kind] ?? "interacted with"} @${handle}` :
    `@${handle} ${OURS[interaction.kind] ?? interaction.kind}`

/**
 * One exchange between a person and one of the user's accounts: which way it went (an arrow in from them, out from
 * the account), what it was, the words of a reply or the post's opening, and when. With `link` it opens the post.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function InteractionRow({
  interaction,
  account,
  link,
  className
}: {
  readonly interaction: Interaction
  readonly account: AccountRef
  readonly link?: RenderProp
  readonly className?: string
}) {
  const incoming = interaction.direction === "fromThem"
  const at = DateTime.toDate(interaction.at)
  const words = interaction.text ??
    (interaction.post === null || interaction.post === undefined ? null : unescapeText(interaction.post.post.text))
  const Arrow = incoming ? ArrowDownLeftIcon : ArrowUpRightIcon

  return (
    <li
      data-slot="interaction-row"
      data-direction={interaction.direction}
      className={cn(
        "relative grid grid-cols-[32px_minmax(0,1fr)_auto] items-start gap-3 py-3",
        link !== undefined &&
          "has-[a[data-slot=interaction-open]:focus-visible]:rounded-[8px] has-[a[data-slot=interaction-open]:focus-visible]:shadow-focus [&>*:not(a)]:pointer-events-none [&>*:not(a)]:relative",
        className
      )}
    >
      {link === undefined ? null : renderElement("a", {
        "data-slot": "interaction-open",
        "aria-label": `Open: ${interactionSentence(interaction, account.handle)}`,
        className: "absolute -inset-x-2 inset-y-0 rounded-[8px] outline-none hover:bg-bg-3/50"
      }, link)}
      <span
        className={cn(
          "relative grid size-8 place-items-center rounded-[10px]",
          incoming ? "bg-accent-100 text-accent-700 dark:text-accent" : "bg-bg-3 text-icon-strong"
        )}
      >
        <Arrow aria-hidden="true" className="size-4" strokeWidth={2} />
        <AccountAvatar
          account={account}
          size="xs"
          className="absolute -end-1.5 -bottom-1.5 size-4 text-[8px] ring-2 ring-(--surface,var(--color-bg))"
        />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-[14px] leading-5 font-medium text-fg">{interactionSentence(interaction, account.handle)}</p>
        {words === null ? null : <p className="line-clamp-2 text-[13px] leading-[18px] text-fg-muted">{words}</p>}
      </div>
      <time dateTime={at.toISOString()} className="pt-px text-[13px] leading-5 whitespace-nowrap text-fg-muted tabular">
        {format(at, "d MMM")}
      </time>
    </li>
  )
}
