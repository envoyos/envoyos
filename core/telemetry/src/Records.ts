/**
 * Restrict provider responses to trace references, timings and approved dimensions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { Schema } from "effect"

import { fields, references } from "./Attributes.ts"

type Row = typeof Telemetry.records.Type["rows"][number]

const spanId = /^[0-9a-f]{16}$/

const identifier = (input: unknown, bytes: 8 | 16) => {
  if (typeof input !== "string") return null

  const expected = bytes === 8 ? spanId : /^[0-9a-f]{32}$/

  if (expected.test(input)) return input

  const decoded = Buffer.from(input, "base64")

  return decoded.length === bytes && decoded.toString("base64") === input ? decoded.toString("hex") : null
}

const measurement = (input: unknown) => {
  if (input === null || typeof input !== "number" && typeof input !== "string") return null

  const number = Number(input)

  return Number.isFinite(number) && number >= 0 ? number : null
}

/**
 * Normalize OTLP identifiers and preserve SQL timings without returning statement text.
 *
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export const record = (input: Record<string, unknown>): Row => {
  const safe = fields(Object.entries(input))
  const count = measurement(input["db.query.count"])
  const operation = typeof input.operation === "string" &&
      /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD|PostgreSQL) [a-zA-Z0-9./:_-]{1,96}$/.test(input.operation)
      && !/bot[0-9]+:/i.test(input.operation) ?
    input.operation
    : String(safe.operation ?? "unknown")

  return {
    ...Object.fromEntries(references.filter((key) => safe[key]).map((key) => [key, safe[key]])),
    ...(typeof safe.measuredMs === "number" ? { measuredMs: safe.measuredMs } : {}),
    ...(typeof safe.reason === "string" ? { reason: safe.reason } : {}),
    ...(typeof safe.service === "string" ? { service: safe.service } : {}),
    ...(typeof safe.provider === "string" ? { provider: safe.provider } : {}),
    ...(typeof safe.attempt === "number" ? { attempt: safe.attempt } : {}),
    at: measurement(input.at) ?? 0,
    app: Schema.is(Telemetry.application)(safe.app) ? safe.app : null,
    operation,
    trace: identifier(input.trace, 16),
    span: identifier(input.span, 8),
    parent: identifier(input.parent, 8),
    outcome: String(safe.outcome ?? safe.status ?? "unknown"),
    durationMs: measurement(input.durationMs),
    database: count === null ? null : {
      count: Math.trunc(count),
      totalMs: measurement(input["db.query.total_ms"]) ?? 0,
      maxMs: measurement(input["db.query.max_ms"]) ?? 0,
      failed: Math.trunc(measurement(input["db.query.failed"]) ?? 0)
    }
  }
}

/**
 * A fixed search, an individual trace or recent logs.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Selection =
  | {
    kind: "logs"
    trace?: string | undefined
    app?: string | undefined
    level?: typeof Telemetry.level.Type | undefined
  }
  | { kind: "trace"; id: string }
  | { kind: "search"; app?: string | undefined; mode: typeof Telemetry.search.Type }

/**
 * The most rows one read returns: 500 spans of one trace, otherwise 100 logs or traces. A provider reads one more
 * row to tell a full window from a capped one.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const limit = (selection: Selection) => selection.kind === "trace" ? 500 : 100
