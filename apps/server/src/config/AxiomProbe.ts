/**
 * Send only generated markers. Require both query datasets to return this probe's trace.
 * @stability unstable
 * @since 0.0.1
 */
import { secretHex } from "@envoyos/crypto/Random"
import { Clock, Effect, Redacted, Schedule, Schema } from "effect"
import { HttpClientRequest } from "effect/http"

import { ProviderCheckError } from "./ProviderCheckError.ts"

const accepted = Schema.Struct({
  partialSuccess: Schema.optionalKey(Schema.Struct({
    rejectedSpans: Schema.optionalKey(Schema.Literals([0, "0"])),
    rejectedDataPoints: Schema.optionalKey(Schema.Literals([0, "0"])),
    rejectedLogRecords: Schema.optionalKey(Schema.Literals([0, "0"]))
  }))
})

const result = Schema.Struct({
  tables: Schema.NonEmptyArray(Schema.Struct({ columns: Schema.Array(Schema.Array(Schema.String)) }))
})

const rejected = Effect.mapError(() => new ProviderCheckError({ reason: "Rejected" }))

/**
 * Sends one probe log, span and metric to Axiom, then queries the log and trace datasets until the probe trace appears.
 * @internal
 */
export const probeAxiom = Effect.fnUntraced(function*<R>(
  check: (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<unknown, ProviderCheckError, R>,
  endpoint: string,
  read: Redacted.Redacted<string>,
  ingest: Redacted.Redacted<string>,
  logs: string,
  traces: string,
  metrics: string
) {
  const now = yield* Clock.currentTimeMillis
  const timeUnixNano = String(now) + "000000"
  const traceId = secretHex().slice(0, 32)
  const spanId = secretHex().slice(0, 16)
  const name = "envoyos.configuration.probe"
  const resource = { attributes: [{ key: "service.name", value: { stringValue: "envoyos-probe" } }] }
  const scope = { name }
  const signal = {
    logs: {
      resourceLogs: [{
        resource,
        scopeLogs: [{
          scope,
          logRecords: [
            { timeUnixNano, traceId, spanId, severityNumber: 9, severityText: "Info", body: { stringValue: name } }
          ]
        }]
      }]
    },
    traces: {
      resourceSpans: [{
        resource,
        scopeSpans: [{
          scope,
          spans: [
            {
              name,
              traceId,
              spanId,
              kind: 1,
              startTimeUnixNano: timeUnixNano,
              endTimeUnixNano: String(now + 1) + "000000"
            }
          ]
        }]
      }]
    },
    metrics: {
      resourceMetrics: [{
        resource,
        scopeMetrics: [{
          scope,
          metrics: [
            { name: "envoyos_configuration_probe", gauge: { dataPoints: [{ timeUnixNano, asDouble: 1 }] } }
          ]
        }]
      }]
    }
  }
  for (const [kind, dataset] of [["logs", logs], ["traces", traces], ["metrics", metrics]] as const) {
    const response = yield* check(
      HttpClientRequest.post(endpoint + "/v1/" + kind).pipe(
        HttpClientRequest.setHeaders({
          Authorization: "Bearer " + Redacted.value(ingest),
          [kind === "metrics" ? "x-axiom-metrics-dataset" : "x-axiom-dataset"]: dataset
        }),
        HttpClientRequest.bodyJsonUnsafe(signal[kind])
      )
    )
    yield* Schema.decodeUnknownEffect(accepted)(response).pipe(rejected)
  }
  for (const dataset of [logs, traces]) {
    yield* Effect.gen(function*() {
      const response = yield* check(
        HttpClientRequest.post(endpoint + "/v1/query/_apl?format=tabular").pipe(
          HttpClientRequest.setHeaders({ Authorization: "Bearer " + Redacted.value(read) }),
          HttpClientRequest.bodyJsonUnsafe({
            apl: "['" + dataset + "'] | where trace_id == '" + traceId + "' | project trace_id | take 1",
            startTime: new Date(now - 60000).toISOString(),
            endTime: new Date((yield* Clock.currentTimeMillis) + 1000).toISOString()
          })
        )
      )
      const { tables } = yield* Schema.decodeUnknownEffect(result)(response).pipe(rejected)
      if (tables[0].columns[0]?.[0] !== traceId) return yield* new ProviderCheckError({ reason: "Rejected" })
    }).pipe(Effect.retry({ schedule: Schedule.spaced("1 second"), times: 7 }))
  }
})
