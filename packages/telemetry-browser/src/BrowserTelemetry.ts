/**
 * Scoped browser telemetry for direct and proxied application API clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Observation } from "@envoyos/protocol/BrowserTelemetry"
import { Effect, FiberSet, identity, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { observeErrors } from "./Errors.ts"
import { aggregate } from "./Histogram.ts"
import { observePerformance } from "./Performance.ts"
import type { Samples } from "./Requests.ts"

const valid = Schema.is(Observation)

/**
 * Install once per app scope. Request durations come from `requests`, which the app's API client records into with
 * `Requests.observe`; every 5 seconds the samples become one `requests` histogram per route and status class. Pass
 * the error callback to React. A session without a CSRF proof, as on the share host, reports without the header.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const install = Effect.fnUntraced(function*<E>(
  base: URL,
  revision: string,
  session: Effect.Effect<{ readonly csrf?: string | undefined }, E>,
  requests: Samples
) {
  const transport = HttpClient.withScope(yield* HttpClient.HttpClient)
  const run = yield* FiberSet.makeRuntime<never, void, never>()
  const listeners = new AbortController()
  const { signal } = listeners
  const pending: Array<typeof Observation.Type> = []
  let ready = false
  let csrf: string | undefined
  let busy = false
  let disabled = false
  let dropped = 0
  let resume = 0

  const send = Effect.fnUntraced(
    function*(proof: string | undefined, events: Array<typeof Observation.Type>) {
      const request = HttpClientRequest.post(base.href.replace(/\/$/, "") + "/telemetry/browser").pipe(
        proof ? HttpClientRequest.setHeader("x-csrf", proof) : identity,
        HttpClientRequest.bodyJsonUnsafe({ revision, events })
      )

      const response = yield* transport.execute(request)

      if (response.status >= 300) dropped += events.length
      if ([401, 403, 409].includes(response.status)) disabled = true
      if (response.status === 429) resume = performance.now() + 60000
    },
    Effect.scoped,
    Effect.withTracerEnabled(false),
    Effect.provideService(HttpClient.TracerPropagationEnabled, false),
    Effect.provideService(FetchHttpClient.RequestInit, { credentials: "include", keepalive: true, redirect: "error" }),
    Effect.timeout("3 seconds")
  )

  function flush() {
    if (!ready || busy || disabled || !pending.length || signal.aborted || performance.now() < resume) return

    const events = pending.splice(0, 16)

    busy = true
    run(
      send(csrf, events).pipe(
        Effect.catch(() => Effect.sync(() => {
          dropped += events.length
        })),
        Effect.ensuring(Effect.sync(() => {
          busy = false

          if (pending.some((event) => event._tag === "error")) flush()
        }))
      )
    )
  }

  function emit(event: typeof Observation.Type) {
    if (disabled || signal.aborted) return

    if (pending.length >= 32 || !valid(event)) {
      dropped++
      return
    }

    pending.push(event)

    if (event._tag === "error" || pending.length >= 16) flush()
  }

  function tick() {
    for (const event of aggregate(requests.take())) emit(event)

    flush()
  }

  const timer = window.setInterval(tick, 5000)

  yield* Effect.addFinalizer(() => Effect.sync(() => {
    listeners.abort()
    window.clearInterval(timer)
    pending.length = 0
    ready = false
    csrf = undefined
  }))

  const capture = observeErrors(emit, signal)

  observePerformance(emit, signal)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) tick()
  }, { signal })

  run(session.pipe(Effect.match({
    onSuccess: (proof) => {
      csrf = proof.csrf
      ready = true
      flush()
    },
    onFailure: () => {
      disabled = true
      pending.length = 0
    }
  })))

  const navigation = (started: number) => {
    window.requestAnimationFrame(() => emit({
      _tag: "duration",
      operation: "navigation",
      value: performance.now() - started
    }))
  }

  return { capture, navigation, dropped: () => dropped }
})
