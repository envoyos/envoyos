/**
 * Device scopes an application asks the owner to grant when one of its clients pairs through Core, such as a browser
 * extension, a mobile app or a sync client.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { DeviceId, displayName, OwnerId } from "./Identifiers.ts"

/**
 * One scope a paired device may hold. Home shows the label in the pairing review.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Scope = Schema.Struct({
  name: Schema.String.check(Schema.isMaxLength(64), Schema.isPattern(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/)),
  label: displayName,
  risk: Schema.Literals(["read", "write"])
})

/**
 * The manifest's device declaration. It requires the `devices.pair` capability.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Devices = Schema.Struct({
  scopes: Schema.Array(Scope).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(8),
    Schema.makeFilter((items) => new Set(items.map((item) => item.name)).size === items.length || "Duplicate scope")
  )
})

/**
 * What Core answers when an app verifies a paired device's token: the device, the owner it acts for, the scopes it
 * holds that the app still declares, and when the token expires, in Unix milliseconds. The answer may be cached for
 * up to 15 seconds. Core pushes `DeviceRevoked` on the installed watch when the token stops working sooner.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Verified = Schema.Struct({
  device: DeviceId,
  owner: OwnerId,
  scopes: Schema.Array(Scope.fields.name),
  expires: Schema.Int
})
