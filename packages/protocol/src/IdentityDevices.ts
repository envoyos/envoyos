/**
 * Request and response schemas for pairing delegated clients and for the paired terminal's read-only snapshots.
 * The server checks authority and device state separately.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { DeviceId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import * as Telemetry from "./Telemetry.ts"

const binding = {
  label: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(80)),
  app: Schema.NonEmptyString
}

/**
 * Asks to pair a client. A terminal reads the system, a device, service or agent creates or reads one app's records,
 * and a worker executes one app's jobs.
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
 * What a pending pairing asks for, shown to the owner before approval.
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
  pairUntil: Schema.Number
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
  app: Schema.optionalKey(Telemetry.application),
  since: Schema.optionalKey(Telemetry.window),
  level: Schema.optionalKey(Telemetry.level),
  mode: Schema.optionalKey(Telemetry.search),
  id: Schema.optionalKey(Telemetry.traceId),
  panel: Schema.optionalKey(Telemetry.panel)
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

/**
 * A terminal snapshot. Its shape depends on the subcommand and follows the owner-safe projection in the server.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TerminalSnapshot = Schema.Json.annotate({
  description: "Open by design: each terminal subcommand projects its own owner-safe columns for display."
})
