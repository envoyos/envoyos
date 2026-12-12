import type { XUser } from "@envoyos/tide-domain/x/XUser"
import { type ReactNode, useMemo } from "react"

import { Avatar } from "../../avatar.tsx"
import { cn } from "../../lib/cn.ts"
import { avatarSource } from "../post/media-sources.ts"
import { VerifiedMark } from "../post/x-badges.tsx"

/** A person's X image at `pixels` CSS pixels, with their initials while it loads or when there is none. */
export function PersonAvatar({ person, pixels = 36 }: { readonly person: XUser; readonly pixels?: number }) {
  const style = useMemo(() => ({ width: pixels, height: pixels }), [pixels])
  return (
    <Avatar
      name={person.name}
      size="sm"
      style={style}
      {...(person.avatarUrl === null ? {} : { src: avatarSource(person.avatarUrl, pixels) })}
    />
  )
}

/**
 * A person in a short list (who engaged with a post, who is closest, who just followed): their image, name and
 * handle, and what matters about them here at the end. With `href` the row opens them.
 */
export function PersonRow({
  person,
  trailing,
  href,
  className
}: {
  readonly person: XUser
  /** At the end: "Liked, 2h in", "14 interactions". */
  readonly trailing?: ReactNode
  readonly href?: string
  readonly className?: string
}) {
  const body = (
    <>
      <PersonAvatar person={person} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1 text-[14px] leading-5">
          <span className="truncate font-medium text-fg">{person.name}</span>
          <VerifiedMark user={person} />
        </span>
        <span className="truncate text-[13px] leading-[18px] text-fg-muted">@{person.handle}</span>
      </span>
      {trailing === undefined ?
        null :
        <span className="shrink-0 text-end text-[13px] leading-[18px] text-fg-muted">{trailing}</span>}
    </>
  )
  const row = cn("flex items-center gap-3 rounded-md px-2 py-2", className)
  return href === undefined ?
    <div className={row}>{body}</div> :
    (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className={cn(
          row,
          "transition-[background-color,scale] duration-100 hover:bg-hover focus-ring active:scale-[.99]"
        )}
      >
        {body}
      </a>
    )
}
