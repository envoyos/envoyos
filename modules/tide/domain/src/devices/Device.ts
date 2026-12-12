/**
 * The devices that call tide with a token: the extension in each browser, the agent on each machine, a phone.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { Scope } from "../Auth.ts"
import { AccountId, DeviceId, UserId, XUserId } from "../Ids.ts"
import { User } from "../users/User.ts"

/**
 * What a device is called: trimmed, 1 to 50 characters ("Helium on MacBook", "T3 on the VPS").
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeviceName = Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(50)).pipe(
  Schema.annotate({ identifier: "@envoyos/tide-domain/devices/Device/DeviceName" })
)

/**
 * The scopes a device is given: at least one, each once.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeviceScopes = Schema.Array(Scope).check(Schema.isMinLength(1), Schema.isUnique())

/**
 * A device token's record: whose it is, what it is called, what it may do, and when it was last used. The token itself is
 * shown once, when it is made ({@link NewDevice}); the server keeps only its hash.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Device extends Schema.Class<Device>("@envoyos/tide-domain/devices/Device/Device")({
  id: DeviceId,
  userId: UserId,
  name: DeviceName,
  scopes: DeviceScopes,
  createdAt: Schema.DateTimeUtc,
  lastUsedAt: Schema.NullOr(Schema.DateTimeUtc),
  revokedAt: Schema.NullOr(Schema.DateTimeUtc),
  expiresAt: Schema.optionalKey(Schema.DateTimeUtc),
  inactive: Schema.optionalKey(Schema.Boolean)
}) {}

/**
 * A device just made, with its token: the only time the token is shown.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class NewDevice extends Schema.Class<NewDevice>("@envoyos/tide-domain/devices/Device/NewDevice")({
  device: Device,
  token: Schema.String
}) {}

/**
 * One of the user's X accounts as a device sees it: enough for the extension to say whether an X account it captures
 * is one of them, and verified.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class DeviceAccount extends Schema.Class<DeviceAccount>("@envoyos/tide-domain/devices/Device/DeviceAccount")({
  id: AccountId,
  handle: Schema.String,
  xUserId: Schema.NullOr(XUserId),
  verified: Schema.Boolean
}) {}

/**
 * Who a device token belongs to: the device, its user, and the user's active X accounts. The extension shows it to
 * confirm the token it was given.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class DeviceIdentity extends Schema.Class<DeviceIdentity>("@envoyos/tide-domain/devices/Device/DeviceIdentity")({
  device: Device,
  user: User,
  accounts: Schema.Array(DeviceAccount)
}) {}
