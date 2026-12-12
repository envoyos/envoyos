/**
 * Scoped browser telemetry for direct and proxied application API clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { observation, traceId } from "@envoyos/protocol/BrowserTelemetry"
import { Effect, Exit, FiberSet, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { observeErrors } from "./Errors.ts"
import { observePerformance } from "./Performance.ts"

const valid = Schema.is(observation)

const isTrace = Schema.is(traceId)

/**
 * Install once per app scope. Pass the resulting client to the app API and the error callback to React.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const install = Effect.fnUntraced(function*(
  base: URL,
  revision: string,
  session: Effect.Effect<{ readonly csrf: string }, unknown>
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
        HttpClientRequest.setHeader("x-envoyos-csrf", proof),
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

  const timer = window.setInterval(flush, 5000)

  yield* Effect.addFinalizer(() => Effect.sync(() => {
    listeners.abort()
    window.clearInterval(timer)
    pending.length = 0
    csrf = undefined
  }))

  const capture = observeErrors(emit, signal)

  observePerformance(emit, signal)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush()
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

  const client = HttpClient.transformResponse(yield* HttpClient.HttpClient, (request) => Effect.suspend(() => {
    const started = performance.now()

    return request.pipe(Effect.onExit((exit) => Effect.sync(() => {
      emit({ _tag: "duration", operation: "api", value: performance.now() - started })

      if (Exit.isFailure(exit)) {
        if (!Exit.hasInterrupts(exit)) emit({ _tag: "api_failure", status: "network" })
        return
      }

      if (exit.value.status < 400) return

      const trace = exit.value.headers["x-envoyos-trace-id"]

      emit({
        _tag: "api_failure",
        status: exit.value.status < 500 ? "4xx" : "5xx",
        ...isTrace(trace) ? { traceId: trace } : {}
      })
    })))
  }))

  const navigation = (started: number) => {
    window.requestAnimationFrame(() => emit({
      _tag: "duration",
      operation: "navigation",
      value: performance.now() - started
    }))
  }

  return { client, capture, navigation, dropped: () => dropped }
})
