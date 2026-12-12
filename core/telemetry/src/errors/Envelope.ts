/**
 * A minimal Sentry envelope with no user identity, exception message or request context.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { errorType } from "@envoyos/protocol/BrowserTelemetry"
import { Effect, Redacted } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { randomUUID } from "node:crypto"

import type { Frame } from "./Location.ts"

/**
 * Only allowlisted attributes enter the reporting queue.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Fault {
  readonly app: string
  readonly platform: "browser" | "server"
  readonly type: typeof errorType.Type
  readonly frame?: Frame | undefined
  readonly trace?: { readonly traceId: string; readonly spanId: string } | undefined
}

/**
 * A DSN can only send to its configured project. HTTP is reserved for loopback testing.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const destination = (value: Redacted.Redacted<string>) => Effect.try({
  try: () => {
    const url = new URL(Redacted.value(value))
    const project = url.pathname.split("/").pop()
    const local = url.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(url.hostname)

    if (
      !(local || url.protocol === "https:") || !project || !/^\d+$/.test(project) ||
      !/^[A-Za-z0-9_-]{8,128}$/.test(url.username) || url.password || url.search || url.hash
    ) throw new Error()

    const key = Redacted.make(url.username)

    url.username = ""
    url.pathname = url.pathname.slice(0, -project.length) + "api/" + project + "/envelope/"

    return { key, url: url.href }
  },
  catch: () => "Invalid ENVOYOS_ERROR_DSN"
})

/**
 * Deliver a single envelope with a stable grouping key and a unique occurrence ID.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const send = Effect.fnUntraced(
  function*(
    target: Effect.Success<ReturnType<typeof destination>>,
    revision: string,
    environment: string,
    fault: Fault,
    now: number
  ) {
    const { app, frame, platform, trace, type } = fault
    const eventId = randomUUID().replaceAll("-", "")
    const frames = frame ?
      [{
        filename: frame.file,
        lineno: frame.line,
        colno: frame.column,
        in_app: true
      }] :
      []
    const event = {
      event_id: eventId,
      timestamp: now / 1000,
      platform: platform === "browser" ? "javascript" : "node",
      environment,
      release: revision,
      level: "error",
      fingerprint: [app, platform, type, frame?.file ?? "unknown", String(frame?.line ?? 0)],
      tags: { app, platform },
      exception: { values: [{ type, value: type, ...frame ? { stacktrace: { frames } } : {} }] },
      ...trace ? { contexts: { trace: { trace_id: trace.traceId, span_id: trace.spanId } } } : {}
    }
    const body = JSON.stringify({ event_id: eventId }) + "\n" + JSON.stringify({ type: "event" }) + "\n" +
      JSON.stringify(event) + "\n"

    const request = HttpClientRequest.post(target.url).pipe(
      HttpClientRequest.setHeader("X-Sentry-Auth", "Sentry sentry_version=7, sentry_key=" + Redacted.value(target.key)),
      HttpClientRequest.bodyText(body, "application/x-sentry-envelope")
    )

    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* client.execute(request)

    return response.status >= 200 && response.status < 300
  },
  Effect.scoped,
  Effect.timeout("2 seconds"),
  Effect.withTracerEnabled(false),
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  Effect.provide(FetchHttpClient.layer),
  Effect.match({ onSuccess: (ok) => ok, onFailure: () => false })
)
