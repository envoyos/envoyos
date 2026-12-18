/**
 * Send only generated markers. Require both query datasets to return this probe's trace.
 * @stability unstable
 * @since 0.0.1
 */
import { secretHex } from "@envoyos/crypto/Random"
import { Clock, Effect, Schedule, Schema } from "effect"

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

/** @internal */
export const probeAxiom = Effect.fnUntraced(function*(
  check: (url: string, init: RequestInit) => Effect.Effect<unknown, unknown>,
  endpoint: string,
  read: string,
  ingest: string,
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
    const response = yield* check(endpoint + "/v1/" + kind, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + ingest,
        [kind === "metrics" ? "x-axiom-metrics-dataset" : "x-axiom-dataset"]: dataset
      },
      body: JSON.stringify(signal[kind])
    })
    yield* Schema.decodeUnknownEffect(accepted)(response)
  }
  for (const dataset of [logs, traces]) {
    yield* Effect.gen(function*() {
      const response = yield* check(endpoint + "/v1/query/_apl?format=tabular", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + read },
        body: JSON.stringify({
          apl: "['" + dataset + "'] | where trace_id == '" + traceId + "' | project trace_id | take 1",
          startTime: new Date(now - 60000).toISOString(),
          endTime: new Date((yield* Clock.currentTimeMillis) + 1000).toISOString()
        })
      })
      const { tables } = yield* Schema.decodeUnknownEffect(result)(response)
      if (tables[0].columns[0]?.[0] !== traceId) return yield* Effect.fail("Missing probe")
    }).pipe(Effect.retry({ schedule: Schedule.spaced("1 second"), times: 7 }))
  }
})
