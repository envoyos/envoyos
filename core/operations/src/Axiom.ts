/**
 * Opt-in Axiom reads use a separate token and fixed projections for OTLP datasets.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { reject } from "@envoyos/integrations/Authority"
import { references } from "@envoyos/telemetry/Attributes"
import * as Monitoring from "@envoyos/telemetry/Monitoring"
import { limit, record, type Selection } from "@envoyos/telemetry/Records"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { DateTime, Effect, Option, type Redacted, Schema } from "effect"
import { HttpClientRequest } from "effect/http"

const table = Schema.Struct({
  tables: Schema.Array(Schema.Struct({
    fields: Schema.Array(Schema.Struct({ name: Schema.String })),
    columns: Schema.Array(Schema.Array(Schema.Json))
  }))
})

// Native OTLP datasets store unmapped attributes in a map. Older datasets use flat columns.
const custom = "extend custom=column_ifexists(\"attributes.custom\",dynamic({}))"

const attribute = (key: string) => `column_ifexists("attributes.${key}",column_ifexists("${key}",custom["${key}"]))`

const projection = (selection: Selection) => {
  const evidence = [...references, "service", "provider", "reason", "attempt", "measuredMs"].map((key) =>
    key + "=" + attribute(key)
  )

  if (selection.kind === "logs") {
    const severity = { info: 9, warning: 13, error: 17 }[selection.level ?? "info"]

    return [
      custom,
      "extend app=" + attribute("app"),
      ...(selection.app ? [`where app == "${selection.app}"`] : []),
      ...(selection.trace ? [`where column_ifexists("trace_id", "") == "${selection.trace}"`] : []),
      ...(selection.level ? ["where column_ifexists(\"severity_number\", 0) >= " + severity] : []),
      [
        "project _time, app",
        ...evidence,
        "trace=column_ifexists(\"trace_id\", \"\")",
        "span=column_ifexists(\"span_id\", \"\")",
        "durationMs=" + attribute("durationMs"),
        "operation=" + attribute("operation"),
        "outcome=column_ifexists(\"severity_text\", \"\")"
      ].join(", "),
      "order by _time desc",
      "take " + (limit(selection) + 1)
    ]
  }

  const filter = selection.kind === "trace" ?
    "trace_id == \"" + selection.id + "\""
    : selection.mode === "slow"
    ? "duration >= 1s"
    : selection.mode === "failures"
    ? "error == true"
    : "name != \"OPTIONS unmatched\""

  const counters = ["count", "total_ms", "max_ms", "failed"].map((key) =>
    `['db.query.${key}']=${attribute("db.query." + key)}`
  )

  return [
    // A new dataset has no span columns until its first ingest.
    [
      "extend name=column_ifexists(\"name\",\"\")",
      "trace_id=column_ifexists(\"trace_id\",\"\")",
      "duration=column_ifexists(\"duration\",0ms)",
      "error=column_ifexists(\"error\",false)"
    ].join(", "),
    "where " + filter,
    custom,
    [
      "project _time",
      "app=" + attribute("app"),
      "trace=trace_id, span=column_ifexists(\"span_id\",\"\"), parent=column_ifexists(\"parent_span_id\",\"\")",
      "operation=name, durationMs=duration / 1ms",
      `outcome=tostring(coalesce(${attribute("outcome")},column_ifexists("status.code","unknown")))`,
      ...counters,
      ...evidence
    ].join(", "),
    ...(selection.kind === "search" && selection.app ? [`where app == "${selection.app}"`] : []),
    // A search lists traces, not spans: each trace's earliest matching span, as the local history keeps it.
    ...(selection.kind === "search" ? ["summarize arg_min(_time, *) by trace"] : []),
    selection.kind === "trace" ? "order by _time asc" : "order by _time desc",
    "take " + (limit(selection) + 1)
  ]
}

const query = Effect.fnUntraced(function*(
  kind: "logs" | "traces",
  stages: ReadonlyArray<string>,
  from: number,
  to: number,
  token: Redacted.Redacted<string>
) {
  const { axiom } = yield* TelemetryConfig
  const host = axiom.domain
  const name = axiom[kind]

  if (host === undefined || name === undefined) return yield* reject("Unavailable")

  const apl = ["['" + name + "']", ...stages].join(" | ")
  const request = HttpClientRequest.post("https://" + host + "/v1/query/_apl?format=tabular").pipe(
    HttpClientRequest.bearerToken(token),
    HttpClientRequest.bodyJsonUnsafe({
      apl,
      startTime: new Date(from).toISOString(),
      endTime: new Date(to).toISOString()
    })
  )
  const { tables } = yield* Schema.decodeUnknownEffect(table)(
    yield* Monitoring.execute(request).pipe(
      Effect.catchTag("MonitoringError", (error) => Effect.fail(reject(error.reason)))
    )
  ).pipe(Effect.catchTag("SchemaError", () => Effect.fail(reject("Unavailable"))))
  const result = tables[0]

  if (!result || result.columns.length !== result.fields.length) return yield* reject("Unavailable")

  return (result.columns[0] ?? []).slice(0, 501).map((_, index) => {
    const row = Object.fromEntries(
      result.fields.map((field, position) => [field.name, result.columns[position][index]])
    )
    const date = typeof row._time === "string" ? Option.getOrUndefined(DateTime.make(row._time)) : undefined

    return { row, at: date ? DateTime.toEpochMillis(date) : 0 }
  })
})

/**
 * Return no arbitrary fields from tabular APL results.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const read = Effect.fnUntraced(function*(
  selection: Selection,
  from: number,
  to: number,
  token: Redacted.Redacted<string>
) {
  const rows = yield* query(selection.kind === "logs" ? "logs" : "traces", projection(selection), from, to, token)

  return {
    rows: rows.slice(0, limit(selection)).map(({ row, at }) => record({ ...row, at })),
    truncated: rows.length > limit(selection)
  }
})

/**
 * Aggregate the unsampled HTTP log stream. Trace sampling must never change request totals.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const requests = Effect.fnUntraced(function*(
  panel: string,
  apps: ReadonlyArray<string>,
  from: number,
  to: number
) {
  const token = (yield* TelemetryConfig).axiom.readToken

  if (token === undefined) return yield* reject("Unavailable")

  const byApp = panel === "applications"
  const stages = [
    custom,
    ...["app", "operation", "method"].map((key) => `extend ${key}=tostring(${attribute(key)})`),
    `extend status=tolong(${attribute("status")}), durationMs=toreal(${attribute("durationMs")})`,
    "where method != \"\" and status >= 100 and durationMs >= 0",
    ...(panel === "authentication" ? ["where operation startswith \"/identity/\""] : []),
    "summarize requests=count(), errors=countif(status >= 500), p95=percentile(durationMs,95), latest=max(_time)" +
    (byApp ? " by app" : ""),
    "project _time=latest, requests, errors, p95" + (byApp ? ", app" : ""),
    "take 500"
  ]
  const rows = yield* query("logs", stages, from, to, token)
  const values: Record<string, number> = {}
  let collectedAt = 0

  for (const { row, at } of rows) {
    if (at < from || at > to || typeof row.requests !== "number" || typeof row.errors !== "number") continue
    if (byApp && (typeof row.app !== "string" || row.app !== "system" && !apps.includes(row.app))) continue

    const prefix = byApp ? row.app + "." : ""
    values[prefix + "requests"] = row.requests
    values[prefix + (byApp ? "errors" : "server_errors")] = row.errors
    if (panel === "overview" && typeof row.p95 === "number") values.p95_seconds = row.p95 / 1000
    collectedAt = Math.max(at, collectedAt)
  }

  if (!collectedAt) return yield* reject("Unavailable")

  return { values, collectedAt }
})
