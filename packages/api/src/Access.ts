/**
 * The owner's access lists: sessions, paired devices, guest invitations, saved credentials, shares and the audit log.
 * Each list pages newest first. Rows carry metadata only: never a secret, token, proof or stored value.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ShareAction, ShareAudience, ShareResource } from "@envoyos/protocol/Sharing"
import { Scope } from "@envoyos/sdk/Devices"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { Uuid } from "./Contract.ts"

const time = Schema.Int

/**
 * Rows per access page.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const accessPageSize = 50

/**
 * One page of an access list. `next` is the cursor of the following page, and `null` on the last one. Pass it back as
 * `before`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessPage = <Row extends Schema.Top>(row: Row) =>
  Schema.Struct({ items: Schema.Array(row), next: Schema.NullOr(Uuid) })

/**
 * A browser the owner is signed in with. `browser` names it, such as "Chrome on Mac", or is `null` when it did not say.
 * `current` marks the session that made the request. Times use Unix milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessSession = Schema.Struct({
  id: Uuid,
  browser: Schema.NullOr(Schema.String),
  current: Schema.Boolean,
  verified: time,
  lastUse: time,
  expires: time
})

/**
 * A paired client. `expires` is `null` until the owner approves it, and `lastUse` until it first signs a request. An
 * installed app's client, of kind `app`, holds `scopes` the app declares, with their labels. Every other kind holds
 * `actions` and no scopes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessDevice = Schema.Struct({
  id: Uuid,
  name: Schema.String,
  kind: Schema.String,
  app: Schema.String,
  actions: Schema.Array(Schema.String),
  scopes: Schema.Array(Scope),
  expires: Schema.NullOr(time),
  lastUse: Schema.NullOr(time),
  revoked: Schema.Boolean
})

/**
 * A guest invitation. `guest` is `null` until a guest claims it. `expires` is `ongoingAccess` for access that never
 * ends. `demo` marks an invitation to a registered demo app, whose records can be reset.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessGuest = Schema.Struct({
  id: Uuid,
  name: Schema.String,
  app: Schema.String,
  demo: Schema.Boolean,
  role: Schema.String,
  workspace: Schema.String,
  actions: Schema.Array(Schema.String),
  revision: Schema.Int,
  redeemUntil: time,
  createdAt: Schema.NullOr(time),
  guest: Schema.NullOr(GuestId),
  expires: time,
  confirmed: Schema.Boolean,
  revoked: Schema.Boolean
})

/**
 * A saved credential's metadata and the records that use it. The encrypted value is never read.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessCredential = Schema.Struct({
  id: Uuid,
  service: Schema.String,
  purpose: Schema.String,
  createdAt: Schema.NullOr(time),
  rotatedAt: Schema.NullOr(time),
  lastUsedAt: Schema.NullOr(time),
  version: Schema.String,
  suspended: Schema.Boolean,
  dependents: Schema.Array(Schema.String)
})

const shareTerms = {
  audience: ShareAudience,
  guest: Schema.NullOr(GuestId),
  resource: ShareResource,
  resourceName: Schema.NullOr(Schema.String),
  resourceId: Uuid,
  actions: Schema.Array(ShareAction),
  live: Schema.Boolean,
  publishedRevision: Schema.NullOr(Schema.String),
  indexed: Schema.Boolean,
  passphraseRequired: Schema.Boolean,
  limit: Schema.NullOr(Schema.Int),
  maxFiles: Schema.NullOr(Schema.Int),
  maxBytes: Schema.NullOr(Schema.Number)
}

/**
 * A share grant and its state now. `app` is the installation slug when the share belongs to an installed app.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessShare = Schema.Struct({
  id: Uuid,
  ...shareTerms,
  app: Schema.String,
  name: Schema.String,
  installationRevision: Schema.NullOr(Schema.Int),
  createdAt: Schema.NullOr(time),
  uses: Schema.Int,
  expires: time,
  revoked: Schema.NullOr(time),
  status: Schema.Literals(["Active", "Revoked", "Expired", "Unavailable", "Limit reached"])
})

/**
 * One identity audit record. Share records also carry the share's terms at read time, and their actor and target.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessAudit = Schema.Struct({
  id: Uuid,
  action: Schema.String,
  decision: Schema.String,
  at: time,
  trace: Schema.String,
  actor: Schema.optionalKey(Schema.String),
  target: Schema.optionalKey(Schema.String),
  audience: Schema.optionalKey(Schema.NullOr(ShareAudience)),
  guest: Schema.optionalKey(Schema.NullOr(GuestId)),
  resource: Schema.optionalKey(Schema.NullOr(ShareResource)),
  resourceName: Schema.optionalKey(Schema.NullOr(Schema.String)),
  resourceId: Schema.optionalKey(Schema.NullOr(Uuid)),
  actions: Schema.optionalKey(Schema.NullOr(Schema.Array(ShareAction))),
  live: Schema.optionalKey(Schema.NullOr(Schema.Boolean)),
  publishedRevision: Schema.optionalKey(Schema.NullOr(Schema.String)),
  indexed: Schema.optionalKey(Schema.NullOr(Schema.Boolean)),
  passphraseRequired: Schema.optionalKey(Schema.NullOr(Schema.Boolean)),
  limit: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  maxFiles: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  maxBytes: Schema.optionalKey(Schema.NullOr(Schema.Number)),
  applicationId: Schema.optionalKey(Schema.NullOr(Schema.String)),
  grantExpires: Schema.optionalKey(Schema.NullOr(time))
})
