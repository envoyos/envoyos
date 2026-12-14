/**
 * Opt-in Axiom reads use a separate token and fixed projections for OTLP datasets.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { reject } from "@envoyos/integrations/Authority"
import { Config, DateTime, Effect, Option, type Redacted, Schema } from "effect"
import { HttpClientRequest } from "effect/http"

import { references } from "../Attributes.ts"
import { execute } from "./Query.ts"
import { record, type Selection } from "./Records.ts"

const table = Schema.Struct({
  tables: Schema.Array(Schema.Struct({
    fields: Schema.Array(Schema.Struct({ name: Schema.String })),
    columns: Schema.Array(Schema.Array(Schema.Json))
  }))
})

/**
 * Restrict names to valid dataset identifiers before URL or APL interpolation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const dataset = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,128}$/))

/**
 * Only Axiom edge deployments can receive the selected token.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const domain = Schema.Literals(["us-east-1.aws.edge.axiom.co", "eu-central-1.aws.edge.axiom.co"])

const projection = (selection: Selection) => {
  const evidence = [...references, "service", "provider", "reason", "attempt", "measuredMs"].map((key) =>
    key + "=column_ifexists('attributes." + key + "',column_ifexists('" + key + "',null))"
  )

  if (selection.kind === "logs") {
    const severity = { info: 9, warning: 13, error: 17 }[selection.level ?? "info"]

    return [
      "extend app=column_ifexists(\"attributes.app\", column_ifexists(\"app\", \"\"))",
      ...(selection.app ? ["where app == \"" + selection.app + "\""] : []),
      ...(selection.trace ? ["where trace_id == \"" + selection.trace + "\""] : []),
      ...(selection.level ? ["where column_ifexists(\"severity_number\", 0) >= " + severity] : []),
      [
        "project _time, app",
        ...evidence,
        "trace=column_ifexists(\"trace_id\", \"\")",
        "span=column_ifexists(\"span_id\", \"\")",
        "durationMs=column_ifexists(\"attributes.durationMs\", column_ifexists(\"durationMs\", -1))",
        "operation=column_ifexists(\"attributes.operation\", column_ifexists(\"operation\", \"\"))",
        "outcome=column_ifexists(\"severity_text\", \"\")"
      ].join(", "),
      "order by _time desc",
      "take 100"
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
    "['db.query." + key + "']=column_ifexists('attributes.db.query." + key + "',column_ifexists('db.query." + key +
    "',0))"
  )

  return [
    "where " + filter,
    "project _time, app=column_ifexists(\"attributes.app\",column_ifexists(\"app\",\"\")), trace=trace_id, span=span_id, parent=parent_span_id, operation=name, durationMs=duration / 1ms, outcome=tostring(column_ifexists('attributes.outcome',column_ifexists('status.code','unknown'))), " +
    [...counters, ...evidence].join(", "),
    ...(selection.kind === "search" && selection.app ? [`where app == "${selection.app}"`] : []),
    selection.kind === "trace" ? "order by _time asc" : "order by _time desc",
    selection.kind === "trace" ? "take 500" : "take 100"
  ]
}

const query = Effect.fnUntraced(function*(
  kind: "logs" | "traces",
  stages: ReadonlyArray<string>,
  from: number,
  to: number,
  token: Redacted.Redacted<string>
) {
  const host = yield* Config.schema(domain, "AXIOM_DOMAIN")
  const name = yield* Config.schema(dataset, kind === "logs" ? "AXIOM_LOGS" : "AXIOM_TRACES")
  const apl = ["['" + name + "']", ...stages].join(" | ")
  const request = HttpClientRequest.post("https://" + host + "/v1/query/_apl?format=tabular").pipe(
    HttpClientRequest.bearerToken(token),
    HttpClientRequest.bodyJsonUnsafe({
      apl,
      startTime: new Date(from).toISOString(),
      endTime: new Date(to).toISOString()
    })
  )
  const { tables } = yield* Schema.decodeUnknownEffect(table)(yield* execute(request))
  const result = tables[0]

  if (!result || result.columns.length !== result.fields.length) return yield* reject("Unavailable")

  return (result.columns[0] ?? []).slice(0, 500).map((_, index) => {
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

  return rows.map(({ row, at }) => record({ ...row, at }))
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
  const token = yield* Config.Redacted("AXIOM_READ_TOKEN")
  const byApp = panel === "applications"
  const stages = [
    ...["app", "operation", "method", "status", "durationMs"].map((key) =>
      `extend ${key}=column_ifexists("attributes.${key}",column_ifexists("${key}",${
        ["status", "durationMs"].includes(key) ? "-1" : "\"\""
      }))`
    ),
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
