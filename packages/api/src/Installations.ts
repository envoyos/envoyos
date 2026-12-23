/**
 * Owner-visible installation metadata and revision-checked changes.
 * @stability unstable
 * @since 0.0.1
 */
import { HostStatus, LinkKind, LinkMode, Request } from "@envoyos/protocol/Agent"
import { ConfigurationEdit, ConfigurationPlan } from "@envoyos/protocol/HostProviders"
import { capability } from "@envoyos/sdk/Capability"
import { Requirement } from "@envoyos/sdk/Connections"
import { FreshSignInRequired } from "@envoyos/sdk/Errors"
import { applicationId, displayName, InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { Dashboard } from "@envoyos/sdk/Manifest"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"

import { operationErrors as error, Uuid } from "./Contract.ts"
import { FreshSignIn, OwnerSession } from "./Security.ts"

// These endpoints check a fresh sign-in per action inside the handler, so they declare the error themselves.
const freshErrors = [...error, FreshSignInRequired]
const file = HttpApiSchema.StreamUint8Array({ contentType: "application/octet-stream" })
const params = { id: Uuid }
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
  id: Uuid,
  invitation: Schema.NonEmptyString,
  redeemUntil: Schema.Int,
  expires: Schema.Int
})

/**
 * How one event subscription delivered: the deliveries the subscribing app's job completed, and its failed runs the
 * owner has not retried yet, newest first and at most 20. `at` is in Unix milliseconds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LinkDeliveries = Schema.Struct({
  delivered: Schema.Int,
  failed: Schema.Array(Schema.Struct({ run: RunId, at: Schema.Int }))
})

/**
 * One grant between two installed apps, from either side. `status` is `blocked` for a granted link the runtime
 * refuses because the `apps` kill switch blocks either app or the caller lost the link's capability, and `unavailable`
 * for a granted link whose provider is not running, comes from another publisher or changed the operation's contract. `title`, `risk` and `approval`
 * describe an operation the provider offers now. `deliveries` comes with each event subscription the app holds.
 * Times are Unix milliseconds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class AppLink extends Schema.Opaque<AppLink>()(Schema.Struct({
  id: Uuid,
  caller: Schema.Struct({ id: InstallationId, slug: applicationId, name: Schema.String }),
  provider: Schema.Struct({ slug: applicationId, name: Schema.String, installed: Schema.Boolean }),
  kind: LinkKind,
  name: Schema.String,
  version: revision,
  mode: LinkMode,
  status: Schema.Literals(["granted", "pending", "revoked", "blocked", "unavailable"]),
  revision,
  purpose: Schema.String,
  grantedAt: Schema.NullOr(Schema.Int),
  revokedAt: Schema.NullOr(Schema.Int),
  title: Schema.optionalKey(Schema.String),
  risk: Schema.optionalKey(Schema.Literals(["read", "write"])),
  approval: Schema.optionalKey(Schema.Literal("always")),
  deliveries: Schema.optionalKey(LinkDeliveries)
})) {}

/**
 * An installation's connections to other apps: the links it holds as a caller and the links others hold to it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class AppLinks extends Schema.Opaque<AppLinks>()(
  Schema.Struct({ uses: Schema.Array(AppLink), provides: Schema.Array(AppLink) })
) {}

/**
 * An owner change to one link at the revision shown. Revoking, switching an operation to `ask` and pausing an event
 * subscription narrow access. Confirming a pending link and switching to `allow` widen it, so they need a fresh
 * sign-in.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LinkChange = Schema.Union([
  Schema.Struct({ revision, action: Schema.Literals(["revoke", "confirm"]) }),
  Schema.Struct({ revision, action: Schema.Literal("mode"), mode: LinkMode })
])

/**
 * Manage independent installations through an owner session.
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const installations = HttpApiGroup.make("installations").add(
  HttpApiEndpoint.get("kitDownload", "/system/application-host/kit/:id", {
    params,
    error: freshErrors,
    success: file
  }).annotate(OpenApi.Summary, "Download a prepared recovery kit"),
  HttpApiEndpoint.get("download", "/system/installations/:id/export", { params, error: freshErrors, success: file })
    .annotate(OpenApi.Summary, "Export an installation's data"),
  HttpApiEndpoint.get("agent", "/system/application-host", { error, success: Schema.NullOr(HostStatus) }).annotate(
    OpenApi.Summary,
    "Read the host agent state"
  ),
  HttpApiEndpoint.post("domainLink", "/system/application-host/domain-link", {
    error,
    payload: Schema.Struct({ operation: Uuid }),
    success: Schema.Struct({ host: Schema.String, proof: Schema.String })
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Issue the domain proof for a host operation"),
  HttpApiEndpoint.post("planConfiguration", "/system/application-host/plan", {
    error,
    payload: ConfigurationEdit,
    success: ConfigurationPlan
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Plan an application configuration change"),
  HttpApiEndpoint.post("submit", "/system/application-host", {
    error: freshErrors,
    payload: Request,
    success: Schema.Struct({ id: Uuid })
  }).annotate(OpenApi.Summary, "Send a request to the host agent"),
  HttpApiEndpoint.post("invite", "/system/installations/:id/invite", {
    params: installation,
    error,
    payload: Invite,
    success: Invitation
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Invite a guest to an installation"),
  HttpApiEndpoint.get("list", "/system/installations", { error, success: Schema.Array(Installed) }).annotate(
    OpenApi.Summary,
    "List installations"
  ),
  HttpApiEndpoint.post("change", "/system/installations/:id", {
    params: installation,
    error: freshErrors,
    payload: Change,
    success: Installed
  }).annotate(OpenApi.Summary, "Approve or change an installation revision"),
  HttpApiEndpoint.get("audit", "/system/installations/:id/audit", { params: installation, error, success: History })
    .annotate(OpenApi.Summary, "List an installation's audit history"),
  HttpApiEndpoint.get("appLinks", "/system/installations/:id/links", { params: installation, error, success: AppLinks })
    .annotate(OpenApi.Summary, "List an installation's connections to other apps"),
  HttpApiEndpoint.post("changeAppLink", "/system/installations/:id/links/:link", {
    params: { ...installation, link: Uuid },
    error: freshErrors,
    payload: LinkChange,
    success: AppLink
  }).annotate(OpenApi.Summary, "Revoke, confirm or change the mode of a connection between apps"),
  HttpApiEndpoint.post("simulate", "/system/installations/:id/simulate", {
    params: installation,
    error,
    payload: Simulation,
    success: Decision
  }).annotate(OpenApi.Summary, "Explain the policy decision for a simulated request")
).middleware(OwnerSession)
