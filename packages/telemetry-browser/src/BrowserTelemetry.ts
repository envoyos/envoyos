/**
 * Scoped browser telemetry for direct and proxied application API clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { observation } from "@envoyos/protocol/BrowserTelemetry"
import { Effect, FiberSet, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { observeErrors } from "./Errors.ts"
import { aggregate } from "./Histogram.ts"
import { observePerformance } from "./Performance.ts"
import type { Samples } from "./Requests.ts"

const valid = Schema.is(observation)

/**
 * Install once per app scope. Request durations come from `requests`, which the app's API client records into with
 * `Requests.observe`; every 5 seconds the samples become one `requests` histogram per route and status class. Pass
 * the error callback to React.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const install = Effect.fnUntraced(function*<E>(
  base: URL,
  revision: string,
  session: Effect.Effect<{ readonly csrf: string }, E>,
  requests: Samples
) {
  const transport = HttpClient.withScope(yield* HttpClient.HttpClient)
  const run = yield* FiberSet.makeRuntime<never, void, never>()
  const listeners = new AbortController()
  const { signal } = listeners
  const pending: Array<typeof observation.Type> = []
  let csrf: string | undefined
  let busy = false
  let disabled = false
  let dropped = 0
  let resume = 0

  const send = Effect.fnUntraced(
    function*(proof: string, events: Array<typeof observation.Type>) {
      const request = HttpClientRequest.post(base.href + "/telemetry/browser").pipe(
        HttpClientRequest.setHeader("x-csrf", proof),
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
    if (!csrf || busy || disabled || !pending.length || signal.aborted || performance.now() < resume) return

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

  function emit(event: typeof observation.Type) {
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
    csrf = undefined
  }))

  const capture = observeErrors(emit, signal)

  observePerformance(emit, signal)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) tick()
  }, { signal })

  run(session.pipe(Effect.match({
    onSuccess: (identity) => {
      csrf = identity.csrf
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
