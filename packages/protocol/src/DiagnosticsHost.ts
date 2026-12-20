/**
 * Project-scoped telemetry and application resource budgets. No SQL text, provider values or container IDs.
 * @stability unstable
 * @since 0.0.1
 */
import { DatabaseProfile } from "@envoyos/sdk/Application"
import { applicationId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/**
 * CPU, memory and database connection limits for one application.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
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
  Small: { cpu: 0.5, memoryMiB: 256, connections: 2 },
  Standard: { cpu: 1, memoryMiB: 512, connections: 3 },
  Large: { cpu: 2, memoryMiB: 1024, connections: 5 }
} as const

/**
 * An owner request to change the resource limits of one application.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ResourceRequest = Schema.Struct({
  action: Schema.Literal("resources"),
  id: Uuid,
  slug: applicationId,
  revision: Schema.Int,
  expected: ResourceLimits,
  ...ResourceLimits.fields
})

/**
 * An alert the host raises to the server.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const HostAlert = Schema.Struct({
  action: Schema.Literal("hostAlert"),
  key: Schema.String.check(Schema.isPattern(/^[a-z0-9.-]{1,85}$/)),
  started: Schema.Int,
  summary: Schema.NonEmptyString.check(Schema.isMaxLength(300)),
  resolved: Schema.Boolean
})

/**
 * An open host alert as diagnostics report it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Incident = Schema.Struct({
  key: HostAlert.fields.key,
  summary: HostAlert.fields.summary,
  started: Schema.Int,
  latest: Schema.Int,
  count: Schema.Int,
  resolved: Schema.NullOr(Schema.Int),
  notified: Schema.Boolean
})

/**
 * CPU and memory of the host machine.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Capacity = Schema.Struct({
  cores: Schema.Int,
  memoryMiB: Schema.Int,
  availableMiB: Schema.Int,
  freeDiskMiB: Schema.Int,
  diskMiB: Schema.Int,
  load: Schema.Finite
})

const sessions = {
  sessions: Schema.Int,
  active: Schema.Int,
  idle: Schema.Int,
  migrating: Schema.Int,
  blocked: Schema.Int
}

/**
 * How the database connection limit is shared out.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ConnectionBudget = Schema.Struct({
  ...sessions,
  maximum: Schema.Int,
  reserved: Schema.Int,
  platform: Schema.Int,
  migrations: Schema.Int,
  applications: Schema.Int,
  available: Schema.Int
})

/**
 * Sessions and size of one database.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DatabaseStatus = Schema.Struct({
  ...sessions,
  name: Schema.String,
  workload: Schema.Literals(["core", "engine", "app"]),
  bytes: Schema.Int,
  runtimeSessions: Schema.Int,
  runtimeActive: Schema.Int,
  longQueries: Schema.Int,
  idleTransactions: Schema.Int,
  deadlocks: Schema.Int,
  limit: Schema.NullOr(Schema.Int),
  indexes: Schema.Int,
  deadRows: Schema.Int
})

const capability = Schema.Literals(["unknown", "available", "disabled", "unavailable"])
const timestamp = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 8640000000000000 }))

/**
 * One classified application log line.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AppLog = Schema.Struct({
  at: timestamp,
  level: Schema.Literals(["Error", "Warning", "Info", "Other"]),
  topic: Schema.Literals(["Migration", "Database", "Worker", "Sign-in", "Storage", "Request", "Application"])
})

/** Allowlisted process observations for the installation owner.
 * @stability unstable
 * @category diagnostics
 * @since 0.0.1
 */
export const AppSample = Schema.Struct({
  sampledAt: timestamp,
  lastSuccess: Schema.NullOr(timestamp),
  database: Schema.Literals(["ready", "saturated", "undersized", "migration", "unavailable"]),
  used: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 64 })),
  max: ResourceLimits.fields.connections,
  poolPending: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  poolCheckoutMs: Schema.optionalKey(Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))),
  issuer: capability,
  transport: Schema.optionalKey(Schema.Literals(["private", "public"])),
  issuerMs: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  worker: Schema.Literals(["starting", "available", "disabled", "unavailable", "stopped"]),
  ai: Schema.optionalKey(capability),
  storage: Schema.optionalKey(capability),
  ready: Schema.Boolean
})

/** Give the owner a corrective action without exposing application errors.
 * @stability unstable
 * @category diagnostics
 * @since 0.0.1
 */
export function diagnosis(sample: typeof AppSample.Type | undefined, now: number) {
  if (!sample || now - sample.sampledAt > 25000 || sample.sampledAt > now + 2000) {
    return "Diagnostics stale. Check the app process and host clock."
  }
  switch (sample.database) {
    case "migration":
      return "Migration mismatch. Restore a matching database point or run the signed migrator."
    case "saturated":
      return "Pool saturated. Shorten transactions or raise the connection limit if the budget allows."
    case "undersized":
      return "Pool too small. Raise the limit to the signed minimum."
    case "unavailable":
      return "Database unavailable. Check PostgreSQL and the runtime role."
  }
  if (!sample.ready && sample.transport === "private") {
    return "Private issuer unavailable. Check Core readiness and the app’s edge network."
  }
  if (!sample.ready) return "Required issuer unavailable. Check Core readiness, DNS and TLS."
}

/**
 * The host diagnostics snapshot.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DiagnosticsHost = Schema.Struct({
  sampledAt: Schema.Int,
  capacity: Capacity,
  connections: ConnectionBudget,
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
    profile: Schema.optionalKey(DatabaseProfile),
    sample: Schema.optionalKey(AppSample),
    logs: Schema.optionalKey(Schema.Array(AppLog).check(Schema.isMaxLength(20))),
    attempts: Schema.Int
  })),
  incidents: Schema.Array(Incident)
})
