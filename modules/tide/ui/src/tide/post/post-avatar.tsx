import type { XUser } from "@envoyos/tide-domain/x/XUser"

import { Avatar } from "../../avatar.tsx"
import { cn } from "../../lib/cn.ts"
import { avatarSource } from "./media-sources.ts"
import { ProfileHoverCard } from "./profile-hover-card.tsx"

const PIXELS = { xs: 20, md: 40 } as const

/** A post author's profile image, which opens their profile on X and shows their card on hover, as X does. */
export function PostAvatar({
  author,
  size = "md",
  className
}: {
  readonly author: XUser | null
  /** `md` (40px) beside a post, `xs` (20px) in a quoted post's byline. */
  readonly size?: keyof typeof PIXELS
  readonly className?: string
}) {
  const image = (
    <Avatar
      name={author?.name ?? "?"}
      size={size}
      className={cn(size === "md" && "size-10", className)}
      {...(author?.avatarUrl ? { src: avatarSource(author.avatarUrl, PIXELS[size]) } : {})}
    />
  )
  if (author === null) return image
  return (
    <ProfileHoverCard
      user={author}
      label={`@${author.handle}`}
      className="inline-flex shrink-0 self-start rounded-full transition-[filter] duration-150 hover:brightness-90"
    >
      {image}
    </ProfileHoverCard>
  )
}
