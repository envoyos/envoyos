import { ActivityIcon, XIcon } from "lucide-react"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface HealthBannerProps {
  readonly account: AccountRef
  /** The leading flag in words: "Reach on @x is 54% of its usual, under 60%." */
  readonly line: string
  /** How many other flags the account has today. */
  readonly others?: number
  /** Opens the explanation. */
  readonly onWhy: () => void
  /** Hides it until tomorrow. */
  readonly onDismiss: () => void
  readonly className?: string
}

/**
 * A quiet line on Home when one of the owner's accounts looks unwell today: its picture, the leading flag in words
 * (and how many more), Why? for the explanation, and a close button that hides it for the day. It informs; it never
 * stops anything.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function HealthBanner({ account, line, others = 0, onWhy, onDismiss, className }: HealthBannerProps) {
  return (
    <div
      data-slot="health-banner"
      className={cn(
        "flex min-w-0 items-center gap-2.5 rounded-[12px] bg-bg-2 py-1.5 ps-3 pe-1.5 text-[14px] leading-5 text-fg shadow-hairline dark:bg-bg-3 dark:shadow-none",
        className
      )}
    >
      <ActivityIcon aria-hidden="true" className="size-4 shrink-0 text-warning-fg" />
      <AccountAvatar account={account} size="xs" className="shrink-0" />
      <p className="min-w-0 flex-1 text-pretty">
        {line}
        {others === 0 ? null : <span className="text-fg-muted">{` And ${others} more.`}</span>}
      </p>
      <Button variant="ghost" size="xs" onClick={onWhy} className="shrink-0">Why?</Button>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={onDismiss}
        aria-label={`Hide @${account.handle}'s health note for today`}
        className="shrink-0 text-fg-muted"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  )
}
