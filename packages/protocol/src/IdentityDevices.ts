/**
 * Request and response schemas for pairing delegated clients and for the paired terminal's read-only snapshots.
 * The server checks authority and device state separately.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Scope } from "@envoyos/sdk/Devices"
import { applicationId, DeviceId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema, Struct } from "effect"

import * as Budgets from "./ai/Budgets.ts"
import * as Connections from "./ai/Connections.ts"
import * as Profiles from "./ai/Profiles.ts"
import * as AIBudgets from "./AIBudgets.ts"
import { Application } from "./Application.ts"
import * as Telemetry from "./Telemetry.ts"

const binding = {
  label: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(80)),
  app: Schema.NonEmptyString
}

/**
 * Asks to pair a client. A terminal reads the system, a device, service or agent creates or reads one app's records,
 * and a worker executes one app's jobs. An `app` client, such as an installed app's browser extension or sync client,
 * asks for scopes the active installed app `app` declares in its manifest `devices`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Pair = Schema.Union([
  Schema.Struct({
    ...binding,
    kind: Schema.Literal("terminal"),
    app: Schema.Literal("system"),
    actions: Schema.Tuple([Schema.Literal("inspect")]),
    resource: Schema.optionalKey(Schema.Never)
  }),
  Schema.Struct({
    ...binding,
    kind: Schema.Literals(["device", "service", "agent"]),
    actions: Schema.Array(Schema.Literals(["create", "read"])).check(Schema.isBetweenLength(1, 2)),
    resource: Schema.optionalKey(Uuid)
  }),
  Schema.Struct({
    ...binding,
    kind: Schema.Literal("worker"),
    actions: Schema.Tuple([Schema.Literal("execute")]),
    resource: Schema.optionalKey(Schema.Never)
  }),
  Schema.Struct({
    label: binding.label,
    kind: Schema.Literal("app"),
    app: applicationId,
    scopes: Schema.Array(Scope.fields.name).check(
      Schema.isBetweenLength(1, 8),
      Schema.makeFilter((names) => new Set(names).size === names.length || "Duplicate scope")
    )
  })
])

/**
 * The code the owner approves on Home and the secret the client polls with. `pairUntil` is in Unix milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Pairing = Schema.Struct({
  id: DeviceId,
  code: Schema.String,
  poll: Schema.String,
  pairUntil: Schema.Number
})

/**
 * Polls a pending pairing with the secret from {@link Pairing}.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Poll = Schema.Struct({ poll: Schema.NonEmptyString.check(Schema.isMaxLength(128)) })

/**
 * A pairing still waiting for the owner, or the issued bearer token, returned once.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PollResult = Schema.Union([
  Schema.Struct({ status: Schema.Literal("pending"), id: DeviceId }),
  Schema.Struct({ status: Schema.Literal("approved"), id: DeviceId, token: Schema.String, expires: Schema.Number })
])

/**
 * The code a pairing client shows.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PairingCode = Schema.Struct({
  code: Schema.String.check(Schema.isPattern(/^[A-F0-9]{4}(-[A-F0-9]{4}){3}$/))
})

/**
 * What a pending pairing asks for, shown to the owner before approval. `application` names an installed app's client:
 * the app's display name and the scopes it asks for, with the labels the app declares.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PairingRequest = Schema.Struct({
  app: Schema.String,
  label: Schema.String,
  kind: Schema.String,
  actions: Schema.Array(Schema.String),
  resource: Schema.NullOr(Schema.String),
  pairUntil: Schema.Number,
  application: Schema.optionalKey(Schema.Struct({ name: Schema.String, scopes: Schema.Array(Scope) }))
})

/**
 * Selects one paired client.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeviceTarget = Schema.Struct({ id: DeviceId })

/**
 * One paired client of the owner.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeviceRecord = Schema.Struct({
  ...PairingRequest.fields,
  expires: Schema.NullOr(Schema.Number),
  lastUse: Schema.NullOr(Schema.Number),
  revoked: Schema.Boolean
})

/**
 * The owner's paired clients, newest pairing first.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeviceList = Schema.Struct({ devices: Schema.Array(DeviceRecord) })

/**
 * A replacement bearer token, returned once. The previous token stops working.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Rotated = Schema.Struct({ id: DeviceId, expires: Schema.NullOr(Schema.Number), token: Schema.String })

/**
 * Options of a terminal snapshot. Windows and filters use the telemetry vocabulary.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TerminalOptions = Schema.Struct({
  app: Schema.optionalKey(Telemetry.Application),
  since: Schema.optionalKey(Telemetry.TimeWindow),
  level: Schema.optionalKey(Telemetry.Level),
  mode: Schema.optionalKey(Telemetry.Search),
  id: Schema.optionalKey(Telemetry.TraceId),
  panel: Schema.optionalKey(Telemetry.Panel)
})

/**
 * Every snapshot a paired terminal can read. `logout` revokes the terminal itself, the only write it can make.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TerminalSubcommand = Schema.Literals([
  "whoami",
  "logout",
  "apps",
  "jobs",
  "storage",
  "workflows",
  "schedules",
  "connections",
  "machines",
  "backup",
  "logs",
  "traces",
  "trace",
  "metrics",
  "telemetry",
  "providers",
  "models",
  "budgets",
  "usage",
  "agents",
  "agent-runs",
  "mcp",
  "clients",
  "invites",
  "shares",
  "bindings"
])

/**
 * One terminal request.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TerminalCommand = Schema.Struct({
  command: TerminalSubcommand,
  options: Schema.optionalKey(TerminalOptions)
})

const snapshot = <const Command extends typeof TerminalSubcommand.Type, Data extends Schema.Top>(
  command: Command,
  data: Data
) => Schema.Struct({ command: Schema.Literal(command), data })

const rows = <Fields extends Schema.Struct.Fields>(fields: Fields) => Schema.Array(Schema.Struct(fields))

const time = Schema.Number

const optionalTime = Schema.NullOr(Schema.Number)

const grant = { id: Uuid, app: Schema.String, expires: optionalTime, revoked: Schema.Boolean }

const terminalSnapshot = Schema.Union([
  snapshot(
    "whoami",
    Schema.Struct({
      owner: Schema.String,
      device: DeviceId,
      label: Schema.String,
      expires: optionalTime,
      actions: Schema.Array(Schema.String)
    })
  ),
  snapshot("logout", Schema.Struct({ revoked: Schema.Literal(true) })),
  snapshot("apps", Schema.Array(Application)),
  snapshot(
    "jobs",
    rows({ id: Uuid, app: Schema.String, job: Schema.String, status: Schema.String, updated: time })
  ),
  snapshot("storage", rows({ app: Schema.String, stored: Schema.Number, reserved: Schema.Number })),
  snapshot(
    "workflows",
    rows({
      app: Schema.String,
      job: Schema.String,
      version: Schema.Int,
      executions: Schema.Int,
      updated: optionalTime
    })
  ),
  snapshot(
    "schedules",
    rows({ id: Uuid, app: Schema.String, job: Schema.String, nextAt: optionalTime, paused: Schema.Boolean })
  ),
  snapshot(
    "connections",
    rows({
      id: Uuid,
      provider: Schema.String,
      label: Schema.String,
      state: Schema.String,
      health: Schema.String,
      checked: optionalTime
    })
  ),
  snapshot(
    "machines",
    rows({
      id: DeviceId,
      capabilities: Schema.Array(Schema.String),
      capacity: Schema.Int,
      advertised: Schema.Int,
      draining: Schema.Boolean,
      heartbeat: optionalTime
    })
  ),
  snapshot("backup", Schema.Record(Schema.String, Schema.Number)),
  snapshot("logs", Telemetry.Records.fields.rows),
  snapshot("traces", Telemetry.Records),
  snapshot("trace", Telemetry.Records),
  snapshot("metrics", Telemetry.PanelSummary),
  snapshot("telemetry", Schema.Struct({ provider: Schema.Literals(["local", "axiom"]) })),
  snapshot("providers", Schema.Array(Connections.Connection)),
  snapshot(
    "models",
    rows({
      ...Profiles.Profile.mapFields(Struct.pick(["name", "model", "provider", "revision", "enabled", "modes"])).fields,
      roles: Profiles.Profile.fields.roles.schema
    })
  ),
  snapshot("budgets", rows({ id: Uuid, ...Budgets.Budget.fields })),
  snapshot("usage", Schema.Array(AIBudgets.CostRow)),
  snapshot("agents", rows({ id: Uuid, revision: Schema.Int, app: Schema.String, created: time })),
  snapshot(
    "agent-runs",
    rows({ id: Uuid, app: Schema.String, agent: Schema.String, status: Schema.String, updated: time })
  ),
  snapshot("mcp", rows({ id: Uuid, name: Schema.String, expires: optionalTime, revoked: Schema.Boolean })),
  snapshot("clients", rows({ ...grant, kind: Schema.String })),
  snapshot("invites", rows(grant)),
  snapshot("shares", rows({ ...grant, revoked: optionalTime })),
  snapshot("bindings", rows({ id: Uuid, app: Schema.String, revision: Schema.Int, active: Schema.Boolean }))
])

/**
 * The codec type of {@link TerminalSnapshot}. Naming it keeps the inferred API contract type small enough to emit.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface TerminalSnapshot extends Schema.Codec<typeof terminalSnapshot.Type, typeof terminalSnapshot.Encoded> {}

/**
 * A terminal snapshot, tagged with the subcommand that produced it. Each subcommand projects only owner-safe columns.
 * Times are Unix milliseconds, storage figures are bytes and costs are microdollars.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TerminalSnapshot: TerminalSnapshot = terminalSnapshot
