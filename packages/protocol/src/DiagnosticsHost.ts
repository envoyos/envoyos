/**
 * Project-scoped telemetry and application resource budgets. No SQL text, provider values or container IDs.
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/** @internal */
export const ResourceLimits = Schema.Struct({
  cpu: Schema.Finite.check(Schema.isBetween({ minimum: 0.25, maximum: 32 }), Schema.isMultipleOf(0.25)),
  memoryMiB: Schema.Int.check(Schema.isBetween({ minimum: 128, maximum: 65536 })),
  connections: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 64 }))
})

/** Resource presets shared by Console and the host service.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const presets = {
  Small: { cpu: 0.5, memoryMiB: 256, connections: 5 },
  Standard: { cpu: 1, memoryMiB: 512, connections: 12 },
  Large: { cpu: 2, memoryMiB: 1024, connections: 20 }
} as const

/** @internal */
export const ResourceRequest = Schema.Struct({
  action: Schema.Literal("resources"),
  id: Schema.String.check(Schema.isUUID()),
  slug: applicationId,
  revision: Schema.Int,
  expected: ResourceLimits,
  ...ResourceLimits.fields
})

/** @internal */
export const HostAlert = Schema.Struct({
  action: Schema.Literal("hostAlert"),
  key: Schema.String.check(Schema.isPattern(/^[a-z0-9.-]{1,85}$/)),
  started: Schema.Int,
  summary: Schema.NonEmptyString.check(Schema.isMaxLength(300)),
  resolved: Schema.Boolean
})

/** @internal */
export const Incident = Schema.Struct({
  key: HostAlert.fields.key,
  summary: HostAlert.fields.summary,
  started: Schema.Int,
  latest: Schema.Int,
  count: Schema.Int,
  resolved: Schema.NullOr(Schema.Int),
  notified: Schema.Boolean
})

/** @internal */
export const Capacity = Schema.Struct({
  cores: Schema.Int,
  memoryMiB: Schema.Int,
  availableMiB: Schema.Int,
  freeDiskMiB: Schema.Int,
  diskMiB: Schema.Int,
  load: Schema.Finite
})

/** @internal */
export const DatabaseStatus = Schema.Struct({
  name: Schema.String,
  bytes: Schema.Int,
  sessions: Schema.Int,
  active: Schema.Int,
  longQueries: Schema.Int,
  idleTransactions: Schema.Int,
  blocked: Schema.Int,
  deadlocks: Schema.Int,
  limit: Schema.Int,
  indexes: Schema.Int,
  deadRows: Schema.Int
})

/** @internal */
export const DiagnosticsHost = Schema.Struct({
  sampledAt: Schema.Int,
  capacity: Capacity,
  databases: Schema.Array(DatabaseStatus),
  containers: Schema.Array(Schema.Struct({
    service: Schema.String,
    cpu: Schema.String,
    memory: Schema.String,
    status: Schema.String
  })),
  apps: Schema.Array(Schema.Struct({
    id: ResourceRequest.fields.id,
    limits: ResourceLimits,
    attempts: Schema.Int
  })),
  incidents: Schema.Array(Incident)
})
