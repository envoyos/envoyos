import type { AccountId } from "../domain/Ids.ts"

import { Avatar, AvatarGroup } from "@envoyos/ui/avatar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"
import { avatarSource } from "./post/media-sources.ts"

/**
 * One of the user's X accounts, as components show it: its handle, its colour, and from its captured X profile its
 * image, display name and check, when captured.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface AccountRef {
  readonly id: AccountId
  readonly handle: string
  readonly colour: string
  readonly avatarUrl: string | null
  /** The display name on X; the handle stands in until a capture shows it. */
  readonly name?: string | null
  /** X Premium's check on the account. */
  readonly verified?: boolean
}

const PIXELS = { xs: 20, sm: 28, md: 36, lg: 48 } as const

/**
 * An account's profile image, its colour behind the initial until the image loads.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function AccountAvatar({
  account,
  size = "sm",
  className
}: {
  readonly account: AccountRef
  readonly size?: keyof typeof PIXELS
  readonly className?: string
}) {
  return (
    <Avatar
      name={account.handle}
      color={account.colour}
      size={size}
      {...(account.avatarUrl === null ? {} : { src: avatarSource(account.avatarUrl, PIXELS[size]) })}
      {...(className === undefined ? {} : { className })}
    />
  )
}

const handles = (accounts: ReadonlyArray<AccountRef>) => accounts.map((account) => `@${account.handle}`).join(", ")

/**
 * Overlapping account avatars; the handles are in a tooltip and in the accessible name.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function AccountStack({
  accounts,
  label,
  size = "xs"
}: {
  readonly accounts: ReadonlyArray<AccountRef>
  /** What the accounts did, before their handles: "Seen by". */
  readonly label: string
  readonly size?: "xs" | "sm"
}) {
  const name = `${label} ${handles(accounts)}`
  return (
    <Tooltip>
      <TooltipTrigger aria-label={name} className="rounded-full">
        <AvatarGroup size={size} max={3} className="-space-x-1.5 *:ring-2">
          {accounts.map((account) => <AccountAvatar key={account.id} account={account} size={size} />)}
        </AvatarGroup>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  )
}
