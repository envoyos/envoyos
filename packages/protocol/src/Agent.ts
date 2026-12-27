/**
 * Owner requests and public receipts for the application host.
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId, InstallationId, OwnerId, Uuid } from "@envoyos/sdk/Identifiers"
import { Setting } from "@envoyos/sdk/Manifest"
import { Schema } from "effect"

import { PointRequest, Points, RestoreReceipt } from "./AppPoints.ts"
import { DiagnosticsHost, ResourceRequest } from "./DiagnosticsHost.ts"
import { DomainRequest, DomainStatus } from "./Domains.ts"
import { ConfigurationRequest, HostProviders, ProviderResult } from "./HostProviders.ts"
import { KitRequest } from "./RecoveryKit.ts"
import { UpdateRequest, Updates } from "./Updates.ts"

const id = Uuid
const digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
const settings = Schema.Record(Schema.String, Schema.String.check(Schema.isMaxLength(4096)))
const target = { id: InstallationId, slug: applicationId, revision: Schema.Int }
const names = Schema.Array(Schema.String)
const purpose = Schema.String.check(Schema.isMaxLength(256))
const risk = Schema.Literals(["read", "write"])

/**
 * What a link grants from its provider: one operation version, one event version, searching one resource kind,
 * resolving the provider's references, or receiving files the provider hands over.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LinkKind = Schema.Literals(["operation", "events", "search", "references", "files"])

/**
 * Whether a granted write operation runs at once or waits for the owner on every call, and whether a granted event
 * subscription delivers or is paused. A provider's `approval: "always"` asks whatever the mode says. Only an
 * operation can ask, and only an event subscription can pause.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LinkMode = Schema.Literals(["allow", "ask", "paused"])

/**
 * One use of another application the owner approves in an install or update review. `provider` is the provider's
 * manifest id. `name` is the operation name, event topic or resource kind, and `*` for references. `version` is 0
 * where it does not apply.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class Link extends Schema.Opaque<Link>()(Schema.Struct({
  provider: applicationId,
  kind: LinkKind,
  name: Schema.String.check(Schema.isPattern(/^(?:\*|[a-z][a-z0-9_.-]{0,127})$/)),
  version: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2147483647 })),
  mode: LinkMode
})) {}

/**
 * One use the release declares, as the review shows it. `selected` uses are part of the plan. `available` means the
 * provider is installed and offers it, so applying grants it at once. Otherwise it waits as a pending request until
 * the owner confirms it in the provider's review. `publisher` is the installed provider's publisher fingerprint.
 * `previousPublisher` is set when the caller's grant pins another publisher: applying leaves that grant pending until
 * the owner confirms it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class ReviewedUse extends Schema.Opaque<ReviewedUse>()(Schema.Struct({
  ...Link.fields,
  providerName: Schema.String,
  purpose,
  required: Schema.Boolean,
  selected: Schema.Boolean,
  available: Schema.Boolean,
  publisher: Schema.optionalKey(digest),
  previousPublisher: Schema.optionalKey(digest),
  title: Schema.optionalKey(Schema.String),
  risk: Schema.optionalKey(risk),
  approval: Schema.optionalKey(Schema.Literal("always"))
})) {}

/**
 * A pending link from an installed caller to the application under review. `confirmable` means this release offers
 * it, so the owner may confirm it here. `callerPublisher` is the caller's publisher fingerprint, and `approval` says
 * the operation asks the owner on every call.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class LinkRequest extends Schema.Opaque<LinkRequest>()(Schema.Struct({
  id,
  caller: applicationId,
  callerName: Schema.String,
  callerPublisher: digest,
  kind: LinkKind,
  name: Link.fields.name,
  version: Link.fields.version,
  purpose,
  confirmable: Schema.Boolean,
  title: Schema.optionalKey(Schema.String),
  risk: Schema.optionalKey(risk),
  approval: Schema.optionalKey(Schema.Literal("always"))
})) {}

/**
 * An owner decision on a deployment: review it, approve it or decline it. `install` approves a catalog app at once.
 * Its `digest` names the release the owner saw, and the host refuses any other.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeploymentRequest = Schema.Union([
  Schema.Struct({ action: Schema.Literal("decline"), approval: digest }),
  Schema.Struct({
    action: Schema.Literal("review"),
    source: Schema.NonEmptyString.check(Schema.isMaxLength(150000)),
    grants: names,
    label: Schema.String,
    links: Schema.optionalKey(Schema.Array(Link).check(Schema.isMaxLength(512))),
    confirm: Schema.optionalKey(Schema.Array(id).check(Schema.isMaxLength(512)))
  }),
  Schema.Struct({ action: Schema.Literal("apply"), approval: digest, publisher: digest, settings }),
  Schema.Struct({ action: Schema.Literal("install"), slug: applicationId, digest, label: Schema.String }),
  Schema.Struct({ action: Schema.Literal("configure"), ...target, settings }),
  Schema.Struct({ action: Schema.Literal("purge"), ...target, confirm: applicationId }),
  Schema.Struct({
    action: Schema.Literals(["start", "stop", "restart", "repair", "disable", "enable", "remove", "export"]),
    ...target
  })
])

/**
 * Every owner request the host agent accepts.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Request = Schema.Union([
  DeploymentRequest,
  KitRequest,
  Schema.Struct({ action: Schema.Literal("archive"), step: Schema.Literals(["now", "drill", "replicate", "check"]) }),
  UpdateRequest,
  PointRequest,
  ResourceRequest,
  ConfigurationRequest,
  DomainRequest
])

/** Authenticated host queue entry.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const Ticket = Schema.Struct({ id, owner: OwnerId, at: Schema.Int, request: Request })

/**
 * What the owner reviews before approving a deployment. `uses` lists every use of another app the release declares,
 * `requests` the pending links from installed callers to this app, `confirm` the requests this plan confirms, and
 * `warnings` the granted links this release would stop serving.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Review = Schema.Struct({
  ...target,
  approval: digest,
  publisher: digest,
  origin: Schema.String,
  version: Schema.String,
  image: Schema.String,
  required: names,
  optional: names,
  grants: names,
  previous: names,
  digest,
  cpu: Schema.Finite,
  memoryMiB: Schema.Int,
  outbound: Schema.optionalKey(names),
  previousOutbound: Schema.optionalKey(names),
  schema: Schema.Struct({ min: Schema.Int, max: Schema.Int }),
  previousSchema: Schema.optionalKey(Schema.Struct({ min: Schema.Int, max: Schema.Int })),
  route: Schema.Literals(["verified", "managed"]),
  requiredDiskMiB: Schema.Int,
  freeDiskMiB: Schema.Int,
  minimumPool: Schema.Int,
  recommendedPool: Schema.Int,
  resources: names,
  reinstall: Schema.Boolean,
  connections: Schema.optionalKey(Schema.Int),
  fields: Schema.Array(Setting),
  official: Schema.Boolean,
  description: Schema.String,
  name: Schema.String,
  expires: Schema.Int,
  update: Schema.Boolean,
  uses: Schema.Array(ReviewedUse),
  requests: Schema.Array(LinkRequest),
  confirm: Schema.Array(id),
  warnings: names
})

/**
 * An application the host agent manages and its health. `paused` means the owner stopped it. `sleeping` means the host
 * stopped an idle background app and starts it again when a job is due.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Managed = Schema.Struct({
  static: Schema.optionalKey(Schema.Literal(true)),
  ...target,
  healthy: Schema.Boolean,
  running: Schema.Boolean,
  paused: Schema.optionalKey(Schema.Boolean),
  sleeping: Schema.optionalKey(Schema.Boolean),
  rollback: Schema.optionalKey(Schema.Struct({ version: Schema.String, digest, grants: names })),
  status: Schema.String,
  version: Schema.String,
  origin: Schema.String,
  exportUntil: Schema.Int,
  fields: Schema.Array(Setting),
  configured: names,
  cpu: Schema.String,
  memory: Schema.String,
  databaseBytes: Schema.Number
})

/**
 * The host record of one owner request and its progress. `results` lists what a settings batch did per provider. It
 * appears while the batch runs, and the entries stay when the request completes or fails.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Receipt = Schema.Struct({
  id,
  owner: OwnerId,
  at: Schema.Int,
  action: Schema.String,
  message: Schema.String,
  phase: Schema.Literals(["running", "failed", "complete"]),
  results: Schema.optionalKey(Schema.Array(ProviderResult))
})

/**
 * A host receipt as the server reports it. `claimed` is true once the single download of a recovery kit happened,
 * which the server records with its `in/claimed-<id>` marker. The host does not know about claims, so only the server
 * sets it, and it is false for every other action.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const HostReceipt = Schema.Struct({ ...Receipt.fields, claimed: Schema.Boolean })

/**
 * How the host was installed and routes its hosts.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Setup = Schema.Struct({
  method: Schema.Literals(["portable", "dokploy"]),
  routing: Schema.Literals(["explicit", "wildcard"]),
  hosts: names
})

/**
 * A release the host offers. `install` is present when the owner has nothing to fill in or choose: it names the exact
 * release and every permission a one-step install grants.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CatalogApp = Schema.Struct({
  slug: applicationId,
  name: Schema.String,
  version: Schema.String,
  description: Schema.String,
  publisher: digest,
  install: Schema.optionalKey(Schema.Struct({ digest, required: names, optional: names }))
})

/**
 * The host agent state Console shows.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Agent = Schema.Struct({
  setup: Schema.optionalKey(Setup),
  at: Schema.Int,
  domain: Schema.String,
  domainChange: Schema.optionalKey(DomainStatus),
  inspectionErrors: Schema.optionalKey(names),
  kit: Schema.optionalKey(Schema.Struct({ required: Schema.Boolean, savedAt: Schema.Int })),
  providers: Schema.optionalKey(HostProviders),
  diagnostics: Schema.optionalKey(DiagnosticsHost),
  points: Schema.optionalKey(Points),
  restores: Schema.optionalKey(Schema.Array(RestoreReceipt)),
  updates: Schema.optionalKey(Updates),
  capacity: Schema.Int,
  review: Schema.NullOr(Review),
  managed: Schema.Array(Managed),
  history: Schema.Array(Receipt),
  catalog: Schema.Array(CatalogApp)
})

/**
 * The host agent state as the server reads it. `offline` is true when the host has not rewritten its state for 90
 * seconds by the server clock. `checkedAt` is that server time, in Unix milliseconds, so the browser never compares
 * `at` with its own clock. Each receipt in `history` says whether its kit was claimed.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const HostStatus = Schema.Struct({
  ...Agent.fields,
  history: Schema.Array(HostReceipt),
  offline: Schema.Boolean,
  checkedAt: Schema.Int
})
