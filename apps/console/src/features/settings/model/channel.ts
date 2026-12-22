/**
 * A delivery channel as the channel list shows it.
 * @stability unstable
 * @since 0.0.1
 */
import { ChannelKind } from "@envoyos/protocol/Notifications"
import { Schema } from "effect"

/**
 * One delivery destination. `verified` and `disabled` are Unix milliseconds, or null when that has not happened.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Channel = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  kind: ChannelKind,
  origin: Schema.NullOr(Schema.String),
  device: Schema.NullOr(Schema.String),
  created: Schema.Int,
  verified: Schema.NullOr(Schema.Int),
  disabled: Schema.NullOr(Schema.Int)
})

/**
 * A decoded channel.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Channel = typeof Channel.Type

/**
 * The channel kinds that have a verified, enabled destination.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function verifiedKinds(channels: ReadonlyArray<Channel>): ReadonlySet<string> {
  return new Set(channels.filter((row) => row.verified !== null && row.disabled === null).map((row) => row.kind))
}
