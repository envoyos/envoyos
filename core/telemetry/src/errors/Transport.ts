/**
 * Deliver only the sanitized fault to the configured error destination.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { deployment } from "@envoyos/integrations/Authority"
import { Config, Effect, Option, Schema } from "effect"
import { HttpClientRequest } from "effect/http"

import { dataset, domain } from "../operations/Axiom.ts"
import { LocalHistory } from "../operations/Local.ts"
import { execute } from "../operations/Query.ts"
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
  const mode = yield* Config.schema(Schema.Literals(["internal", "sentry", "axiom"]), "ENVOYOS_ERROR_PROVIDER")
    .pipe(Config.withDefault("legacy" as const))

  if (mode === "legacy" && Option.isNone(yield* Config.option(Config.Redacted("ENVOYOS_ERROR_DSN")))) return

  if (mode === "internal") {
    const history = yield* Effect.serviceOption(LocalHistory)

    return (fault: Fault, now: number) => Effect.sync(() => {
      if (Option.isSome(history)) {
        history.value.log({
          at: now,
          app: fault.app,
          operation: fault.platform + "." + fault.type,
          outcome: "Error",
          trace: fault.trace?.traceId,
          span: fault.trace?.spanId
        }, 17)
      }

      return true
    })
  }

  const environment = yield* deployment

  if (mode === "axiom") {
    const host = yield* Config.schema(domain, "ENVOYOS_AXIOM_DOMAIN")
    const name = yield* Config.schema(dataset, "ENVOYOS_AXIOM_ERRORS")
    const token = yield* Config.Redacted("ENVOYOS_AXIOM_ERROR_TOKEN")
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
        Effect.match({ onSuccess: accepted, onFailure: () => false })
      )
  }

  const target = yield* destination(yield* Config.Redacted("ENVOYOS_ERROR_DSN"))

  return (fault: Fault, now: number) => send(target, revision, environment, fault, now)
})
