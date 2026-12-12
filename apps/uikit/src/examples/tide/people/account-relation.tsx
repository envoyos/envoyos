import type { ReactNode } from "react"

import { formatDistanceStrict } from "date-fns"
import * as DateTime from "effect/DateTime"
import { ArrowLeftIcon, ArrowLeftRightIcon, ArrowRightIcon, MinusIcon } from "lucide-react"
import type { PersonRelation } from "../../domain/people/Person.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"

/** A change in how a person and an account follow each other. */
export interface RelationChange {
  readonly change: "followed" | "unfollowed" | "followedBy" | "unfollowedBy"
  readonly at: Date
}

const TIE = {
  mutual: { label: "Mutual", icon: ArrowLeftRightIcon, tone: "bg-valid-tint text-valid-fg" },
  followedBy: { label: "Follows you", icon: ArrowLeftIcon, tone: "bg-accent-100 text-accent-700 dark:text-accent" },
  follows: { label: "You follow", icon: ArrowRightIcon, tone: "bg-bg-3 text-fg-muted" },
  none: { label: "No tie yet", icon: MinusIcon, tone: "bg-bg-3 text-fg-muted" }
} as const

const tieOf = ({ follows, followedBy }: Pick<PersonRelation, "follows" | "followedBy">) =>
  follows && followedBy ? TIE.mutual : followedBy ? TIE.followedBy : follows ? TIE.follows : TIE.none

const CHANGE: Readonly<Record<RelationChange["change"], string>> = {
  followed: "You followed them",
  unfollowed: "You unfollowed them",
  followedBy: "They followed you",
  unfollowedBy: "They unfollowed you"
}

/**
 * How a person stands with one of the user's accounts: the tie both ways, the latest change and how long ago, and the
 * smart lists they are on (`lists`, as chips).
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function AccountRelation({
  relation,
  account,
  change,
  lists,
  now,
  className
}: {
  readonly relation: Pick<PersonRelation, "follows" | "followedBy">
  readonly account: AccountRef
  readonly change?: RelationChange
  readonly lists?: ReactNode
  readonly now: Date
  readonly className?: string
}) {
  const tie = tieOf(relation)
  const Icon = tie.icon
  return (
    <div data-slot="account-relation" className={cn("flex flex-col gap-2.5 py-3", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        <AccountAvatar account={account} size="sm" />
        <span className="min-w-0 flex-1 truncate text-[14px] leading-5 font-medium text-fg">@{account.handle}</span>
        <span
          className={cn(
            "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] leading-4 font-semibold",
            tie.tone
          )}
        >
          <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
          {tie.label}
        </span>
      </div>
      {change === undefined ? null : (
        <p className="text-[13px] leading-[18px] text-fg-muted">
          {`${CHANGE[change.change]} ${formatDistanceStrict(change.at, now)} ago`}
        </p>
      )}
      {lists}
    </div>
  )
}

/** A change as it arrives from the API, for `AccountRelation`. */
export const relationChangeOf = (
  change: { readonly change: RelationChange["change"]; readonly at: DateTime.Utc }
): RelationChange => ({ change: change.change, at: DateTime.toDate(change.at) })
