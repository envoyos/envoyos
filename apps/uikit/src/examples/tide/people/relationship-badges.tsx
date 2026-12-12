import { cn } from "@envoyos/ui/lib/cn"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"

/**
 * How a person stands towards one of the user's accounts.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface Standing {
  readonly account: AccountRef
  /** The account follows them. */
  readonly follows: boolean
  /** They follow the account. */
  readonly followedBy: boolean
}

/**
 * No ties: the default for a person seen with no account's standing.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const NO_STANDINGS: ReadonlyArray<Standing> = []

const label = ({ follows, followedBy }: Standing): string | null =>
  follows && followedBy ? "Mutual" : followedBy ? "Follows you" : follows ? "You follow" : null

const sentence = ({ account, follows, followedBy }: Standing): string =>
  follows && followedBy ?
    `@${account.handle} and they follow each other` :
    followedBy ?
    `They follow @${account.handle}` :
    `@${account.handle} follows them`

/**
 * One small pill per account that has a tie with the person: the account's avatar and the tie in a word or two.
 * Accounts with no tie are left out, so an empty list draws nothing.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function RelationshipBadges({
  standings,
  className
}: {
  readonly standings: ReadonlyArray<Standing>
  readonly className?: string
}) {
  const shown = standings.flatMap((standing) => {
    const text = label(standing)
    return text === null ? [] : [{ standing, text }]
  })
  if (shown.length === 0) {
    return null
  }
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {shown.map(({ standing, text }) => (
        <li
          key={standing.account.id}
          className={cn(
            "inline-flex h-6 items-center gap-1.5 rounded-full ps-0.5 pe-2.5 text-[12px] leading-4 font-medium",
            text === "Mutual" ? "bg-valid-tint text-valid-fg" : "bg-bg-3 text-fg-muted"
          )}
        >
          <AccountAvatar account={standing.account} size="xs" />
          <span className="sr-only">{sentence(standing)}</span>
          <span aria-hidden="true">{text}</span>
        </li>
      ))}
    </ul>
  )
}
