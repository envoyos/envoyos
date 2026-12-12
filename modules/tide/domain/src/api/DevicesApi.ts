/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Device, DeviceIdentity, DeviceName, DeviceScopes, NewDevice } from "../devices/Device.ts"
import { Pairing, PairingCode } from "../devices/Pairing.ts"
import { Conflict, Forbidden, NotFound } from "../Errors.ts"
import { DeviceId } from "../Ids.ts"

/**
 * The user's device tokens: listed newest first (revoked ones too), made (the token shown once), paired with a one-time
 * code (`/devices/pairings`: the extension types it in), renamed and revoked. A browser's session only: a device token
 * never makes or changes tokens. A device token can ask only who it is (`/devices/me`).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class DevicesApi extends HttpApiGroup.make("devices").add(
  HttpApiEndpoint.get("list", "/devices", { success: Schema.Array(Device), error: Forbidden }),
  HttpApiEndpoint.get("me", "/devices/me", { success: DeviceIdentity, error: Forbidden }),
  HttpApiEndpoint.post("create", "/devices", {
    payload: Schema.Struct({ name: DeviceName, scopes: DeviceScopes }),
    success: NewDevice,
    error: [Forbidden, Conflict]
  }),
  HttpApiEndpoint.post("pairing", "/devices/pairings", {
    payload: Schema.Struct({ name: DeviceName, scopes: DeviceScopes }),
    success: Pairing,
    error: Forbidden
  }),
  HttpApiEndpoint.patch("rename", "/devices/:id", {
    params: { id: DeviceId },
    payload: Schema.Struct({ name: DeviceName }),
    success: Device,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.delete("revoke", "/devices/:id", {
    params: { id: DeviceId },
    success: HttpApiSchema.NoContent,
    error: [Forbidden, NotFound]
  })
).middleware(Authentication) {}

/**
 * Redeeming a pairing code, with no session or token: the device sends the code it was given and gets its token, once.
 * A code unknown, used or past its 10 minutes is `NotFound` alike, so a guess learns nothing; attempts are limited per
 * address.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class PairingApi extends HttpApiGroup.make("pairing").add(
  HttpApiEndpoint.post("pair", "/devices/pair", {
    payload: Schema.Struct({ code: PairingCode }),
    success: NewDevice,
    error: [NotFound, Conflict]
  })
) {}
