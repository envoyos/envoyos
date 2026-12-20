/**
 * Owner-visible installation metadata and revision-checked changes.
 * @stability unstable
 * @since 0.0.1
 */
import { Agent, Request } from "@envoyos/protocol/Agent"
import { ConfigurationEdit, ConfigurationPlan } from "@envoyos/protocol/HostProviders"
import { Dashboard, displayName } from "@envoyos/sdk/Application"
import { capability } from "@envoyos/sdk/Capability"
import { Requirement } from "@envoyos/sdk/Connections"
import { FreshSignInRequired } from "@envoyos/sdk/Errors"
import { applicationId, InstallationId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"

import { operationErrors as error, uuid } from "./Contract.ts"
import { FreshSignIn, OwnerSession } from "./Security.ts"

// These endpoints check a fresh sign-in per action inside the handler, so they declare the error themselves.
const freshErrors = [...error, FreshSignInRequired]
const file = HttpApiSchema.StreamUint8Array({ contentType: "application/octet-stream" })
const params = { id: uuid }
const installation = { id: InstallationId }
const scope = Schema.Array(capability)
const revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/**
 * Only the host may supply deployment identity, status and effective permissions.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Installed = Schema.Struct({
  id: InstallationId,
  slug: applicationId,
  dashboard: Schema.optionalKey(Dashboard),
  connections: Schema.optionalKey(Schema.Array(Requirement)),
  name: Schema.String,
  defaultName: Schema.String,
  nameLocked: Schema.Boolean,
  web: Schema.Boolean,
  icon: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/))),
  canEnable: Schema.Boolean,
  nameSource: Schema.Literals(["owner", "operator", "publisher"]),
  origin: Schema.String,
  version: Schema.String,
  publisher: Schema.String,
  status: Schema.Literals(["active", "disabled", "removed", "provisioning", "failed"]),
  revision,
  grants: scope,
  guestAccess: Schema.optionalKey(Schema.Struct({ actions: scope, tester: Schema.Boolean })),
  required: scope,
  optional: scope,
  healthy: Schema.Boolean,
  lastUsed: Schema.NullOr(Schema.Int)
})

/**
 * An owner approves the exact revision shown in Console.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Change = Schema.Union([
  Schema.Struct({ revision, action: Schema.Literals(["enable", "disable", "reset"]) }),
  Schema.Struct({
    revision,
    action: Schema.Literal("rename"),
    name: displayName
  }),
  Schema.Struct({ revision, action: Schema.Literal("grants"), grants: scope })
])

/**
 * Redacted events in newest-first order. Times are Unix milliseconds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const History = Schema.Struct({
  retentionDays: Schema.NullOr(Schema.Int),
  events: Schema.Array(Schema.Struct({
    at: Schema.Int,
    actor: Schema.String,
    action: Schema.String,
    target: Schema.String,
    reason: Schema.String,
    outcome: Schema.String,
    requestId: Schema.String,
    digest: Schema.String,
    grants: scope,
    previousRevision: revision,
    revision
  }))
})

/**
 * A simulation explains policy without issuing authority.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Simulation = Schema.Struct({
  operation: capability,
  resource: Schema.String.check(Schema.isPattern(/\S/), Schema.isMaxLength(256))
})

/**
 * The policy explanation contains no credentials.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Decision = Schema.Struct({
  decision: Schema.Literals(["allow", "deny", "approval", "limit"]),
  source: Schema.String,
  reason: Schema.String
})

/**
 * Input for inviting a person to one installation with a role.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Invite = Schema.Struct({
  label: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(100)),
  revision,
  role: Schema.Literals(["reader", "contributor", "tester"]),
  workspace: Schema.String.check(Schema.isPattern(/^(?!test-)[a-z][a-z0-9-]{0,47}$/)),
  actions: scope,
  days: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 365 }))
}).check(Schema.makeFilter(({ actions, role, days }) =>
  actions.some((action) => /\.(read|list)$/.test(action)) &&
  (role !== "reader" || actions.every((action) => /\.(read|list)$/.test(action))) &&
  (role !== "tester" || days >= 1 && days <= 30)
))

/**
 * A created invitation. `redeemUntil` is in Unix milliseconds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Invitation = Schema.Struct({
  id: uuid,
  invitation: Schema.NonEmptyString,
  redeemUntil: Schema.Int,
  expires: Schema.Int
})

/**
 * Manage independent installations through an owner session.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const installations = HttpApiGroup.make("installations").add(
  HttpApiEndpoint.get("kitDownload", "/system/application-host/kit/:id", {
    params,
    error: freshErrors,
    success: file
  }),
  HttpApiEndpoint.get("download", "/system/installations/:id/export", { params, error: freshErrors, success: file }),
  HttpApiEndpoint.get("agent", "/system/application-host", { error, success: Schema.NullOr(Agent) }),
  HttpApiEndpoint.post("domainLink", "/system/application-host/domain-link", {
    error,
    payload: Schema.Struct({ operation: uuid }),
    success: Schema.Struct({ host: Schema.String, proof: Schema.String })
  }).middleware(FreshSignIn),
  HttpApiEndpoint.post("planConfiguration", "/system/application-host/plan", {
    error,
    payload: ConfigurationEdit,
    success: ConfigurationPlan
  }).middleware(FreshSignIn),
  HttpApiEndpoint.post("submit", "/system/application-host", {
    error: freshErrors,
    payload: Request,
    success: Schema.Struct({ id: uuid })
  }),
  HttpApiEndpoint.post("invite", "/system/installations/:id/invite", {
    params: installation,
    error,
    payload: Invite,
    success: Invitation
  }).middleware(FreshSignIn),
  HttpApiEndpoint.get("list", "/system/installations", { error, success: Schema.Array(Installed) }),
  HttpApiEndpoint.post("change", "/system/installations/:id", {
    params: installation,
    error: freshErrors,
    payload: Change,
    success: Installed
  }),
  HttpApiEndpoint.get("audit", "/system/installations/:id/audit", { params: installation, error, success: History }),
  HttpApiEndpoint.post("simulate", "/system/installations/:id/simulate", {
    params: installation,
    error,
    payload: Simulation,
    success: Decision
  })
).middleware(OwnerSession)
