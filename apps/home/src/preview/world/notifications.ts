/**
 * The notifications slice: the owner's delivery channels, including the push devices Home registered.
 * @stability unstable
 * @since 0.0.1
 */
import type { ChannelKind } from "@envoyos/protocol/Notifications"

import type { Cast } from "../cast.ts"

/**
 * One delivery channel, in the shape the channel list serves. Times are Unix milliseconds, or null.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Channel {
  readonly id: string
  readonly label: string
  readonly kind: ChannelKind
  readonly origin: string | null
  readonly device: string | null
  readonly created: number
  readonly verified: number | null
  readonly disabled: number | null
}

/**
 * The notifications slice. Channels are oldest first, as Core lists them.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Notifications {
  readonly channels: ReadonlyArray<Channel>
}

/**
 * Channel ids are UUIDs, as the API requires. The `n`th channel gets a fixed one, so a replay matches.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const channelId = (n: number) => "00000000-0000-4000-9000-" + String(n).padStart(12, "0")

/**
 * The notifications slice of `cast`. An owner starts with one verified email channel and no push device.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeNotifications = (cast: Cast, now: number): Notifications => ({
  channels: cast.owner
    ? [{
      id: channelId(1),
      label: "Personal email",
      kind: "email",
      origin: null,
      device: null,
      created: now - 30 * 86_400_000,
      verified: now - 30 * 86_400_000,
      disabled: null
    }]
    : []
})
