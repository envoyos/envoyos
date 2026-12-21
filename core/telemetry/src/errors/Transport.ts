/**
 * Deliver only the sanitized fault to the configured error destination.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { deployment } from "@envoyos/integrations/Authority"
import { Config, Effect, Option, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"

import { dataset, domain } from "../operations/Axiom.ts"
import { LocalHistory } from "../operations/Local.ts"
import { execute } from "../operations/Query.ts"
import { errorProvider } from "../Provider.ts"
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
  const mode = yield* errorProvider

  if (mode === "internal") {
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

  if (mode === "axiom") {
    const host = yield* Config.schema(domain, "AXIOM_DOMAIN")
    const name = yield* Config.schema(dataset, "AXIOM_ERRORS")
    const token = yield* Config.Redacted("AXIOM_ERROR_TOKEN")
    const request = HttpClientRequest.post("https://" + host + "/v1/ingest/" + name).pipe(
      HttpClientRequest.bearerToken(token)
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

  const target = yield* destination(yield* Config.Redacted("ERROR_DSN"))

  return (fault: Fault, now: number) =>
    send(target, revision, environment, fault, now).pipe(Effect.provideService(HttpClient.HttpClient, client))
})
