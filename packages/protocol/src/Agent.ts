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
import { ConfigurationRequest, HostProviders } from "./HostProviders.ts"
import { KitRequest } from "./RecoveryKit.ts"
import { UpdateRequest, Updates } from "./Updates.ts"

const id = Uuid
const digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
const settings = Schema.Record(Schema.String, Schema.String.check(Schema.isMaxLength(4096)))
const target = { id: InstallationId, slug: applicationId, revision: Schema.Int }
const names = Schema.Array(Schema.String)

/**
 * An owner decision on a deployment: review it, approve it or decline it.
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
    label: Schema.String
  }),
  Schema.Struct({ action: Schema.Literal("apply"), approval: digest, publisher: digest, settings }),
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
 * What the owner reviews before approving a deployment.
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
  update: Schema.Boolean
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
 * The host record of one owner request and its progress.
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
  phase: Schema.Literals(["running", "failed", "complete"])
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
  catalog: Schema.Array(
    Schema.Struct({
      slug: applicationId,
      name: Schema.String,
      version: Schema.String,
      description: Schema.String,
      publisher: digest,
      refresh: Schema.optionalKey(Schema.Boolean)
    })
  )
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
