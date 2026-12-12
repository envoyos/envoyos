import { type ReactNode, useCallback, useState } from "react"

import { HoverCardTrigger } from "@ui-sdk/react/hover-card"
import type { PersonStanding } from "../../domain/people/Person.ts"
import type { XUser } from "../../domain/x/XUser.ts"

import { Avatar } from "@envoyos/ui/avatar"
import { HoverCard, HoverCardContent } from "@envoyos/ui/hover-card"
import { cn } from "@envoyos/ui/lib/cn"
import { compactCount } from "../figure.tsx"
import { StandingBadges } from "../people/standing-badges.tsx"
import { avatarSource, bannerSources } from "./media-sources.ts"
import { AffiliateMark, VerifiedMark } from "./x-badges.tsx"

/**
 * A person's profile on X.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const profileUrl = (user: Pick<XUser, "handle">): string => `https://x.com/${user.handle}`

function Banner({ url }: { readonly url: string }) {
  const [shown, setShown] = useState(false)
  const [failed, setFailed] = useState(false)
  const loaded = useCallback(() => setShown(true), [])
  const fail = useCallback(() => setFailed(true), [])
  const sources = bannerSources(url)
  return (
    <div className="aspect-[3/1] w-full overflow-hidden bg-bg-3">
      {failed ? null : (
        <img
          src={sources.src}
          {...(sources.srcSet === "" ? {} : { srcSet: sources.srcSet, sizes: "300px" })}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={loaded}
          onError={fail}
          className={cn(
            "size-full object-cover transition-opacity duration-300 ease-quick-out motion-reduce:transition-none",
            shown ? "opacity-100" : "opacity-0"
          )}
        />
      )}
    </div>
  )
}

function Count({ value, label }: { readonly value: number; readonly label: string }) {
  return (
    <span>
      <span className="font-bold text-fg tabular">{compactCount(value)}</span> {label}
    </span>
  )
}

/**
 * What the hover card shows: banner, avatar, name, check and badge, handle, bio and counts, as X's own card, with
 * where the person stands with the owner (circle, reply rule) under the handle when given.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ProfilePreview({ user, standing = null }: {
  readonly user: XUser
  readonly standing?: PersonStanding | null
}) {
  const banner = user.bannerUrl
  return (
    <div className="flex flex-col">
      {banner === null ? null : <Banner url={banner} />}
      <div className="flex flex-col gap-3 px-4 pb-4">
        <Avatar
          name={user.name}
          size="xl"
          className={cn("ring-4 ring-popover", banner === null ? "mt-4" : "-mt-8")}
          {...(user.avatarUrl === null ? {} : { src: avatarSource(user.avatarUrl, 64) })}
        />
        <div className="flex min-w-0 flex-col">
          <p className="flex min-w-0 items-center gap-1 text-[17px] leading-6 font-bold text-fg">
            <a
              href={profileUrl(user)}
              target="_blank"
              rel="noreferrer"
              className="truncate rounded-[3px] hover:underline focus-ring"
            >
              {user.name}
            </a>
            <VerifiedMark user={user} className="size-5" />
            <AffiliateMark user={user} />
          </p>
          <p className="truncate text-[15px] leading-5 text-fg-muted">@{user.handle}</p>
          <StandingBadges circle={standing?.circle ?? null} reply={standing?.reply ?? null} className="mt-2" />
        </div>
        {user.bio === null ?
          null :
          <p className="text-[15px] leading-5 whitespace-pre-wrap text-fg [overflow-wrap:anywhere]">{user.bio}</p>}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] leading-5 text-fg-muted">
          <Count value={user.following} label="Following" />
          <Count value={user.followers} label={user.followers === 1 ? "Follower" : "Followers"} />
        </p>
      </div>
    </div>
  )
}

/**
 * A link to someone's profile on X (their name or their avatar) that shows their profile card while the pointer rests
 * on it or focus stays on it, as X does. Pressing it opens their profile on X.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ProfileHoverCard({
  user,
  standing = null,
  label,
  className,
  children
}: {
  readonly user: XUser
  /** Their circle and reply rule, shown under the handle. */
  readonly standing?: PersonStanding | null
  /** The link's accessible name, when its content is only an image. */
  readonly label?: string
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <HoverCard>
      <HoverCardTrigger
        href={profileUrl(user)}
        target="_blank"
        rel="noreferrer"
        {...(label === undefined ? {} : { "aria-label": label })}
        className={cn("outline-none focus-ring", className)}
      >
        {children}
      </HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="w-[300px] overflow-hidden p-0">
        <ProfilePreview user={user} standing={standing} />
      </HoverCardContent>
    </HoverCard>
  )
}
