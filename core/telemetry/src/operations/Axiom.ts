/**
 * Opt-in Axiom reads use a separate token and fixed projections for OTLP datasets.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { reject } from "@envoyos/integrations/Authority"
import { Config, DateTime, Effect, Option, type Redacted, Schema } from "effect"
import { HttpClientRequest } from "effect/http"

import { execute } from "./Query.ts"
import { record, type Selection } from "./Records.ts"

const table = Schema.Struct({
  tables: Schema.Array(Schema.Struct({
    fields: Schema.Array(Schema.Struct({ name: Schema.String })),
    columns: Schema.Array(Schema.Array(Schema.Json))
  }))
})

const dataset = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,128}$/))

const domain = Schema.Literals(["us-east-1.aws.edge.axiom.co", "eu-central-1.aws.edge.axiom.co"])

const projection = (selection: Selection) => {
  if (selection.kind === "logs") {
    const severity = { info: 9, warning: 13, error: 17 }[selection.level ?? "info"]

    return [
      "extend app=column_ifexists(\"attributes.app\", column_ifexists(\"app\", \"\"))",
      ...(selection.app ? ["where app == \"" + selection.app + "\""] : []),
      ...(selection.level ? ["where column_ifexists(\"severity_number\", 0) >= " + severity] : []),
      "project _time, app, trace=trace_id, span=span_id, operation=column_ifexists(\"attributes.operation\", column_ifexists(\"operation\", \"\")), outcome=column_ifexists(\"severity_text\", \"\")",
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
    "project _time, app=column_ifexists(\"attributes.app\",column_ifexists(\"app\",\"\")), trace=trace_id, span=span_id, parent=parent_span_id, operation=name, durationMs=duration / 1ms, outcome=tostring(column_ifexists('status.code','unknown')), " +
    counters.join(", "),
    ...(selection.kind === "search" && selection.app ? [`where app == "${selection.app}"`] : []),
    selection.kind === "trace" ? "order by _time asc" : "order by _time desc",
    selection.kind === "trace" ? "take 500" : "take 100"
  ]
}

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
  const host = yield* Config.schema(domain, "ENVOYOS_AXIOM_DOMAIN")
  const name = yield* Config.schema(dataset, selection.kind === "logs" ? "ENVOYOS_AXIOM_LOGS" : "ENVOYOS_AXIOM_TRACES")
  const apl = ["['" + name + "']", ...projection(selection)].join(" | ")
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

    return record({ ...row, at: date ? DateTime.toEpochMillis(date) : 0 })
  })
})
