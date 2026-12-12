import type { ReactNode } from "react"

import { renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { LockIcon } from "lucide-react"
import type { XUser } from "../../domain/x/XUser.ts"

import { Avatar } from "@envoyos/ui/avatar"
import { cn } from "@envoyos/ui/lib/cn"
import { Figure } from "../figure.tsx"
import { avatarSource } from "../post/media-sources.ts"
import { VerifiedMark } from "../post/x-badges.tsx"
import { NO_STANDINGS, RelationshipBadges, type Standing } from "./relationship-badges.tsx"

/**
 * A person in a list: who they are, their followers, and how they stand towards each of the user's accounts. With
 * `href` (or `link`, a router's `<Link>`) the whole card opens them; the name is the link, so keyboard and screen
 * readers meet it once. `children` go under the badges: what the list knows of them.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PersonCard({
  person,
  standings = NO_STANDINGS,
  href,
  link,
  children,
  className
}: {
  readonly person: XUser
  readonly standings?: ReadonlyArray<Standing>
  readonly href?: string
  readonly link?: RenderProp
  readonly children?: ReactNode
  readonly className?: string
}) {
  const opens = href !== undefined || link !== undefined
  return (
    <article
      data-slot="person-card"
      className={cn(
        "relative grid grid-cols-[44px_minmax(0,1fr)_auto] gap-x-3 gap-y-2.5 border-b border-divider py-4",
        opens &&
          "has-[a[data-slot=person-name]:focus-visible]:shadow-focus",
        className
      )}
    >
      <Avatar
        name={person.name}
        className="size-11"
        {...(person.avatarUrl === null ? {} : { src: avatarSource(person.avatarUrl, 44) })}
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-1 text-[15px] leading-5">
          {opens ?
            renderElement("a", {
              ...(href === undefined ? {} : { href }),
              "data-slot": "person-name",
              className:
                "truncate font-semibold text-fg outline-none after:absolute after:inset-0 after:rounded-[10px]",
              children: person.name
            }, link) :
            <span className="truncate font-semibold text-fg">{person.name}</span>}
          <VerifiedMark user={person} />
          {person.protected ? <LockIcon aria-label="Protected" className="size-3.5 shrink-0 text-fg-muted" /> : null}
        </div>
        <span className="truncate text-[14px] leading-5 text-fg-muted">@{person.handle}</span>
      </div>
      <div className="flex flex-col items-end text-end">
        <span className="text-[15px] leading-5 font-semibold text-fg">
          <Figure value={person.followers} />
        </span>
        <span className="text-[12px] leading-4 text-fg-muted">followers</span>
      </div>
      {person.bio === null ?
        null :
        <p className="col-span-2 col-start-2 line-clamp-2 text-[14px] leading-5 text-fg text-pretty">{person.bio}</p>}
      <RelationshipBadges standings={standings} className="relative col-span-2 col-start-2" />
      {children === undefined ? null : <div className="col-span-2 col-start-2 min-w-0">{children}</div>}
    </article>
  )
}
