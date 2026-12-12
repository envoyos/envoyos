import type { XUser } from "../../domain/x/XUser.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { avatarSource } from "./media-sources.ts"

// X's colours for its checks: blue for Premium, gold for businesses, grey for governments.
const CHECK_TONE = {
  Business: "text-sun",
  Government: "text-outline"
} as const

const CHECK_WORDS = {
  Business: "Verified business",
  Government: "Verified government"
} as const

/**
 * X's check, filled as X draws it and coloured as X colours it: blue, gold for businesses, grey for governments.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function VerifiedMark({ user, className }: { readonly user: XUser; readonly className?: string }) {
  if (!user.verified && user.verifiedType === null) {
    return null
  }
  const type = user.verifiedType === "Business" || user.verifiedType === "Government" ? user.verifiedType : null
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label={type === null ? "Verified" : CHECK_WORDS[type]}
      className={cn("size-[18px] shrink-0", type === null ? "text-accent" : CHECK_TONE[type], className)}
    >
      <path
        fill="currentColor"
        d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"
      />
      <path d="m8.75 12.25 2.25 2.25 4.25-4.5" fill="none" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" />
    </svg>
  )
}

/**
 * The organisation's small square badge X shows after the check, linking to its profile; its name is the label.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function AffiliateMark({ user, className }: { readonly user: XUser; readonly className?: string }) {
  const affiliate = user.affiliate
  if (affiliate === null || affiliate.imageUrl === null) {
    return null
  }
  const image = (
    <img
      src={avatarSource(affiliate.imageUrl, 16)}
      alt={affiliate.label}
      title={affiliate.label}
      width={16}
      height={16}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="size-4 rounded-[3px] bg-bg-3 object-cover outline-1 -outline-offset-1 outline-black/10 dark:outline-white/15"
    />
  )
  return affiliate.url === null ?
    <span className={cn("inline-flex shrink-0", className)}>{image}</span> :
    (
      <a
        href={affiliate.url}
        target="_blank"
        rel="noreferrer"
        className={cn("inline-flex shrink-0 rounded-[3px] outline-none focus-ring", className)}
      >
        {image}
      </a>
    )
}
