/**
 * Bounded local, Loki, Tempo and Axiom diagnostics for an authenticated operator.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { reject } from "@envoyos/integrations/Authority"
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { Config, Effect, Option, Schema } from "effect"

import { provider } from "../Provider.ts"
import * as Axiom from "./Axiom.ts"
import { LocalHistory } from "./Local.ts"
import { get, interval } from "./Query.ts"
import { record, type Selection } from "./Records.ts"

const logs = Schema.Struct({
  status: Schema.Literal("success"),
  data: Schema.Struct({
    result: Schema.Array(Schema.Struct({
      stream: Schema.Record(Schema.String, Schema.String),
      values: Schema.Array(Schema.Array(Schema.Unknown))
    }))
  })
})

const matches = Schema.Struct({
  traces: Schema.optionalKey(Schema.Array(Schema.Struct({
    traceID: Schema.String.check(Schema.isPattern(/^[0-9a-f]{1,32}$/)),
    spanSet: Schema.optionalKey(Schema.Struct({
      spans: Schema.optionalKey(Schema.Array(Schema.Struct({
        name: Schema.optionalKey(Schema.String),
        startTimeUnixNano: Schema.optionalKey(Schema.String),
        attributes: Schema.optionalKey(Schema.Array(Schema.Struct({
          key: Schema.String,
          value: Schema.Struct({ stringValue: Schema.optionalKey(Schema.String) })
        })))
      })))
    })),
    rootTraceName: Schema.optionalKey(Schema.String),
    startTimeUnixNano: Schema.String,
    durationMs: Schema.optionalKey(Schema.Number)
  })))
})

const attribute = Schema.Struct({
  key: Schema.String,
  value: Schema.Record(Schema.String, Schema.Json)
})

const span = Schema.Struct({
  traceId: Schema.String,
  spanId: Schema.String,
  parentSpanId: Schema.optionalKey(Schema.String),
  name: Schema.String,
  startTimeUnixNano: Schema.String.check(Schema.isPattern(/^[0-9]{1,20}$/)),
  endTimeUnixNano: Schema.String.check(Schema.isPattern(/^[0-9]{1,20}$/)),
  status: Schema.optionalKey(Schema.Struct({ code: Schema.optionalKey(Schema.Union([Schema.String, Schema.Int])) })),
  attributes: Schema.optionalKey(Schema.Array(attribute))
})

const waterfall = Schema.Struct({
  batches: Schema.Array(Schema.Struct({
    resource: Schema.Struct({ attributes: Schema.Array(attribute) }),
    scopeSpans: Schema.Array(Schema.Struct({ spans: Schema.Array(span) }))
  }))
})

const trace = Effect.fnUntraced(function*(id: string, from: number, to: number) {
  const result = yield* get("TEMPO", "/api/traces/" + id, {
    start: String(Math.floor(from / 1000)),
    end: String(Math.ceil(to / 1000))
  })
  const { batches } = yield* Schema.decodeUnknownEffect(waterfall)(result)
  const spans = batches.filter((batch) =>
    batch.resource.attributes.some(({ key, value }) =>
      key === "service.name" && value.stringValue === "workspace-server"
    )
  ).flatMap((batch) => batch.scopeSpans.flatMap((scope) => scope.spans))

  return spans.slice(0, 500).map((item) => {
    const attributes = Object.fromEntries(
      (item.attributes ?? []).map(({ key, value }) => [key, value.stringValue ?? value.intValue ?? value.doubleValue])
    )

    return record({
      ...attributes,
      at: Number(item.startTimeUnixNano) / 1e6,
      durationMs: Number(BigInt(item.endTimeUnixNano) - BigInt(item.startTimeUnixNano)) / 1e6,
      operation: item.name,
      trace: item.traceId,
      parent: item.parentSpanId,
      span: item.spanId,
      outcome: item.status?.code === "STATUS_CODE_ERROR" || item.status?.code === 2 ? "Failed" : attributes.outcome
    })
  }).filter((row) => row.trace === id).sort((left, right) => left.at - right.at)
})

const grafana = Effect.fnUntraced(function*(selection: Selection, from: number, to: number) {
  if (selection.kind === "trace") return yield* trace(selection.id, from, to)

  if (selection.kind === "search") {
    const filters = ["resource.service.name = \"workspace-server\""]
    if (selection.mode === "all") filters.push("name != \"OPTIONS unmatched\"")
    if (selection.mode === "slow") filters.push("duration >= 1s")
    if (selection.mode === "failures") filters.push("status = error")
    if (selection.app) filters.push(`span.app = "${selection.app}"`)

    const response = yield* get("TEMPO", "/api/search", {
      q: "{ " + filters.join(" && ") + " } | select(span.app, span.outcome, name)",
      start: String(Math.floor(from / 1000)),
      end: String(Math.ceil(to / 1000)),
      limit: "100"
    })
    const result = yield* Schema.decodeUnknownEffect(matches)(response)

    return (result.traces ?? []).slice(0, 100).map((item) => {
      const spans = item.spanSet?.spans ?? []
      const root = spans.find((span) =>
        span.name === item.rootTraceName && span.startTimeUnixNano === item.startTimeUnixNano
      )
      const outcome = root?.attributes?.find((attribute) => attribute.key === "outcome")?.value.stringValue

      return record({
        at: Number(item.startTimeUnixNano) / 1e6,
        operation: item.rootTraceName,
        outcome: selection.mode === "failures" ? "Failed" : outcome,
        app: selection.app ?? spans.flatMap((span) => span.attributes ?? [])
          .find((attribute) => attribute.key === "app")?.value.stringValue,
        // Tempo search omits leading zeroes. OTLP and Loki retain the full 16 bytes.
        trace: item.traceID.padStart(32, "0"),
        durationMs: item.durationMs
      })
    })
  }

  const filters = ["{service_name=\"workspace-server\"}"]

  if (selection.app) filters.push("app=\"" + selection.app + "\"")
  if (selection.trace) filters.push("trace_id=\"" + selection.trace + "\"")
  if (selection.level) filters.push("severity_number >= " + { info: 9, warning: 13, error: 17 }[selection.level])

  const response = yield* get("LOKI", "/loki/api/v1/query_range", {
    query: filters.join(" | "),
    start: String(from) + "000000",
    end: String(to) + "000000",
    limit: "100"
  })
  const { data } = yield* Schema.decodeUnknownEffect(logs)(response)

  return data.result.flatMap(({ stream, values }) => values.map(([at, , metadata]) => {
    const labels: Record<string, unknown> = { ...stream, ...typeof metadata === "object" && metadata ? metadata : {} }
    return record({
      ...labels,
      at: Number(at) / 1e6,
      trace: labels.trace_id,
      span: labels.span_id,
      outcome: labels.severity_text ?? labels.detected_level,
      measuredMs: Number(labels.measuredMs),
      attempt: Number(labels.attempt)
    })
  })).sort((left, right) => right.at - left.at).slice(0, 100)
})

/**
 * Use the hosted read path only when a separate read credential is configured.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const read = Effect.fn("Telemetry.diagnostics")(function*(
  selection: Selection,
  period: typeof Telemetry.window.Type = "15m"
) {
  if (selection.kind !== "trace" && selection.app !== undefined && !Schema.is(Telemetry.application)(selection.app)) {
    return yield* reject("Invalid")
  }

  if (selection.kind === "trace" && !Schema.is(Telemetry.traceId)(selection.id)) return yield* reject("Invalid")

  if (selection.kind === "logs" && selection.trace !== undefined && !Schema.is(Telemetry.traceId)(selection.trace)) {
    return yield* reject("Invalid")
  }
  const { from, to } = yield* interval(period)
  const mode = yield* provider
  const service = selection.kind === "logs" ? "loki" : "tempo"
  if (mode === "local") {
    const history = yield* Effect.serviceOption(LocalHistory)

    if (Option.isNone(history)) return yield* reject("Unavailable")

    return {
      source: "local",
      from,
      to,
      rows: history.value.read(selection, from, to)
    } satisfies typeof Telemetry.records.Type
  }

  const token = mode === "axiom" ? yield* Config.option(Config.Redacted("AXIOM_READ_TOKEN")) : Option.none()
  if (mode === "axiom" && Option.isNone(token)) return yield* reject("Unavailable")
  const rows = Option.isSome(token)
    ? yield* Axiom.read(selection, from, to, token.value)
    : yield* grafana(selection, from, to)

  return {
    source: Option.isSome(token) ? "axiom" : service,
    from,
    to,
    rows: rows.filter((row) => row.at >= from && row.at <= to)
  } satisfies typeof Telemetry.records.Type
}, outside("telemetry.diagnostics"))
