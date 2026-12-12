import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import type { Sighting } from "../../domain/library/PostCard.ts"
import type { Surface } from "../../domain/x/Surface.ts"

import { Badge } from "@envoyos/ui/badge"
import { cn } from "@envoyos/ui/lib/cn"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"

/** Where on X a post was shown, as X names it. */
export const SURFACE_LABELS: Readonly<Record<Surface, string>> = {
  forYou: "For You",
  following: "Following",
  post: "A post's page",
  profile: "A profile",
  search: "Search",
  bookmarks: "Bookmarks",
  notifications: "Notifications",
  explore: "Explore",
  list: "A list",
  other: "Elsewhere"
}

/**
 * Each time one of the user's accounts was shown the post: which account, where and how far down, X's reason
 * ("Ana Ruiz liked"), whether it was paid for, and when. Newest first.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PostSightings({
  sightings,
  accounts,
  className
}: {
  readonly sightings: ReadonlyArray<Sighting>
  readonly accounts: ReadonlyMap<string, AccountRef>
  readonly className?: string
}) {
  return (
    <ul data-slot="post-sightings" className={cn("flex flex-col", className)}>
      {sightings.map((sighting) => {
        const account = accounts.get(sighting.accountId)
        const at = DateTime.toDate(sighting.at)
        return (
          <li
            key={`${sighting.accountId}-${sighting.at.epochMilliseconds}`}
            className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 [&+li]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            {account === undefined ? <span /> : <AccountAvatar account={account} size="sm" />}
            <div className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-1.5 text-[14px] leading-5 font-medium text-fg">
                <span className="truncate">
                  {SURFACE_LABELS[sighting.surface]}
                  <span className="font-normal text-fg-muted">{`, position ${sighting.position + 1}`}</span>
                </span>
                {sighting.promoted ? <Badge size="sm" tone="paused">Promoted</Badge> : null}
              </span>
              <span className="truncate text-[13px] leading-[18px] text-fg-muted">
                {account === undefined ? "" : `@${account.handle}`}
                {sighting.socialContext === null ? "" : `, ${sighting.socialContext}`}
              </span>
            </div>
            <time dateTime={at.toISOString()} className="text-[13px] text-fg-muted tabular whitespace-nowrap">
              {format(at, "d MMM, HH:mm")}
            </time>
          </li>
        )
      })}
    </ul>
  )
}
