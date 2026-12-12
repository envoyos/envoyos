import { type ReactNode, useCallback, useState } from "react"

import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import { CalendarDaysIcon, LinkIcon, LockIcon, type LucideIcon, MapPinIcon } from "lucide-react"
import type { XUser } from "../../domain/x/XUser.ts"

import { Avatar } from "@envoyos/ui/avatar"
import { cn } from "@envoyos/ui/lib/cn"
import { Figure } from "../figure.tsx"
import { avatarSource, bannerSources } from "../post/media-sources.ts"
import { VerifiedMark } from "../post/x-badges.tsx"
import { NO_STANDINGS, RelationshipBadges, type Standing } from "./relationship-badges.tsx"

function Banner({ url }: { readonly url: string | null }) {
  const [shown, setShown] = useState(false)
  const [failed, setFailed] = useState(false)
  const loaded = useCallback(() => setShown(true), [])
  const fail = useCallback(() => setFailed(true), [])
  const sources = url === null ? null : bannerSources(url)
  return (
    <div className="aspect-[3/1] w-full overflow-hidden bg-bg-3">
      {sources === null || failed ? null : (
        <img
          src={sources.src}
          {...(sources.srcSet === "" ? {} : { srcSet: sources.srcSet, sizes: "(min-width: 768px) 720px, 100vw" })}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={loaded}
          onError={fail}
          className={cn(
            "size-full object-cover transition-opacity duration-300 ease-quick-out",
            shown ? "opacity-100" : "opacity-0"
          )}
        />
      )}
    </div>
  )
}

function Fact({ icon: Icon, children }: { readonly icon: LucideIcon; readonly children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-1.5">
      <Icon aria-hidden="true" className="size-4 shrink-0 text-icon" />
      <span className="truncate">{children}</span>
    </li>
  )
}

/**
 * The top of a person's page: banner, avatar over its lower edge, who they are, their bio and facts, their counts,
 * and how they stand towards each of the user's accounts. `actions` sit across from the avatar.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ProfileHeader({
  person,
  standings = NO_STANDINGS,
  actions,
  heading: Heading = "h1",
  className
}: {
  readonly person: XUser
  readonly standings?: ReadonlyArray<Standing>
  readonly actions?: ReactNode
  /** The name's heading level: `h2` when the page's own title is the `h1`. */
  readonly heading?: "h1" | "h2"
  readonly className?: string
}) {
  const website = person.website === null ? null : person.website.replace(/^https?:\/\//, "").replace(/\/$/, "")
  return (
    <section
      data-slot="profile-header"
      aria-label={person.name}
      className={cn("overflow-hidden border-b border-divider bg-bg", className)}
    >
      <Banner url={person.bannerUrl} />
      <div className="flex flex-col gap-3 px-4 pb-5 sm:px-6">
        <div className="flex items-end justify-between gap-3">
          <Avatar
            name={person.name}
            className="-mt-10 size-20 text-[28px] ring-4 ring-bg sm:-mt-12 sm:size-24 dark:ring-bg-2"
            {...(person.avatarUrl === null ? {} : { src: avatarSource(person.avatarUrl, 96) })}
          />
          {actions === undefined ? null : <div className="flex shrink-0 gap-2 pt-3">{actions}</div>}
        </div>

        <div className="flex flex-col gap-0.5">
          <Heading className="flex min-w-0 items-center gap-1.5 text-[22px] leading-7 font-semibold tracking-[-0.02em] text-fg">
            <span className="truncate">{person.name}</span>
            <VerifiedMark user={person} className="size-5" />
            {person.protected ? <LockIcon aria-label="Protected" className="size-4 shrink-0 text-fg-muted" /> : null}
          </Heading>
          <span className="text-[15px] leading-5 text-fg-muted">@{person.handle}</span>
        </div>

        {person.bio === null ?
          null :
          (
            <p className="max-w-[60ch] text-[15px] leading-[22px] whitespace-pre-line text-fg text-pretty">
              {person.bio}
            </p>
          )}

        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px] leading-5 text-fg-muted">
          {person.location === null ? null : <Fact icon={MapPinIcon}>{person.location}</Fact>}
          {website === null ? null : (
            <Fact icon={LinkIcon}>
              <a
                href={person.website?.startsWith("http") ? person.website : `https://${website}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-[3px] text-accent-700 hover:underline focus-ring dark:text-accent"
              >
                {website}
              </a>
            </Fact>
          )}
          {person.joinedAt === null ? null : (
            <Fact icon={CalendarDaysIcon}>
              Joined {format(DateTime.toDate(person.joinedAt), "MMMM yyyy")}
            </Fact>
          )}
        </ul>

        <p className="flex gap-5 text-[14px] leading-5 text-fg-muted">
          <span>
            <span className="font-semibold text-fg">
              <Figure value={person.following} />
            </span>{" "}
            Following
          </span>
          <span>
            <span className="font-semibold text-fg">
              <Figure value={person.followers} />
            </span>{" "}
            Followers
          </span>
        </p>

        <RelationshipBadges standings={standings} />
      </div>
    </section>
  )
}
