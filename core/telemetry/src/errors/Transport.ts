/**
 * Deliver only the sanitized fault to the configured error destination.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { deployment } from "@envoyos/integrations/Authority"
import { Effect, Option, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"

import { LocalHistory } from "../operations/Local.ts"
import { execute } from "../operations/Query.ts"
import { TelemetryConfig } from "../TelemetryConfig.ts"
import { destination, type Fault, send } from "./Envelope.ts"

const accepted = Schema.is(Schema.Struct({ ingested: Schema.Literal(1), failed: Schema.Literal(0) }))

/**
 * Resolve credentials once at startup and keep internal reports inside this process.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const transport = Effect.fnUntraced(function*(revision: string) {
  const settings = (yield* TelemetryConfig).errors

  if (settings.provider === "internal") {
    const history = yield* Effect.serviceOption(LocalHistory)

    return (fault: Fault, now: number) => Effect.sync(() => {
      if (Option.isNone(history)) return false

      history.value.fault({
        at: now,
        app: fault.app,
        operation: fault.platform + "." + fault.type,
        outcome: "Error",
        trace: fault.trace?.traceId,
        span: fault.trace?.spanId
      })

      return true
    })
  }

  const environment = yield* deployment
  // The reporter outlives the request that reports a defect, so it keeps the client of the runtime that built it.
  const client = yield* HttpClient.HttpClient

  if (settings.provider === "axiom") {
    const request = HttpClientRequest.post("https://" + settings.domain + "/v1/ingest/" + settings.dataset).pipe(
      HttpClientRequest.bearerToken(settings.token)
    )

    return (fault: Fault, now: number) =>
      execute(request.pipe(HttpClientRequest.bodyJsonUnsafe([{
        _time: new Date(now).toISOString(),
        revision,
        environment,
        app: fault.app,
        platform: fault.platform,
        type: fault.type,
        frame: fault.frame,
        trace_id: fault.trace?.traceId,
        span_id: fault.trace?.spanId
      }]))).pipe(
        Effect.withTracerEnabled(false),
        Effect.timeout("2 seconds"),
        Effect.match({ onSuccess: accepted, onFailure: () => false }),
        Effect.provideService(HttpClient.HttpClient, client)
      )
  }

  const target = yield* destination(settings.dsn)

  return (fault: Fault, now: number) =>
    send(target, revision, environment, fault, now).pipe(Effect.provideService(HttpClient.HttpClient, client))
})
