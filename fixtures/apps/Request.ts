/**
 * The request page both fixture builds share: echo and example calls, the details route and browser telemetry.
 * @stability unstable
 * @since 0.0.1
 */
import { makeClient } from "@envoyos/fixture-contract/Client"
import { install } from "@envoyos/telemetry-browser/BrowserTelemetry"
import * as CaughtErrors from "@envoyos/telemetry-browser/CaughtErrors"
import * as Requests from "@envoyos/telemetry-browser/Requests"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FiberSet from "effect/FiberSet"
import { HttpClient } from "effect/http"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { mountLive } from "./Live.ts"
import { mountUploads } from "./Uploads.ts"

/**
 * Show a fixture page that stopped on a failure in its status line, so a browser test fails on that state instead of
 * waiting for content that never comes. Interruption on page exit is not a failure.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const showFailure = <A, E, R>(page: Effect.Effect<A, E, R>) =>
  page.pipe(Effect.catchCauseIf((cause) => !Cause.hasInterruptsOnly(cause), () =>
    Effect.sync(() => {
      const status = document.querySelector("output") ?? document.body.appendChild(document.createElement("output"))
      status.textContent = "This page stopped. Refresh to try again."
      status.dataset.state = "error"
    })))

/**
 * Run the request monitor page: check the API, follow the details route and mount the live or upload views that the
 * query asks for. Ends when the page is hidden for good.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connect = Effect.fn("Fixture.connect")(
  function*(
    id: string,
    base: URL,
    loadDetails: Effect.Effect<{ readonly revision: string }, unknown>
  ) {
    const initial = yield* makeClient(base)
    const requests = Requests.make()
    const telemetry = yield* install(base, import.meta.env.REVISION, initial.session(), requests, CaughtErrors.make())
    const client = yield* makeClient(base).pipe(
      Effect.provideService(HttpClient.HttpClient, Requests.observe(requests)(yield* HttpClient.HttpClient))
    )

    const run = yield* FiberSet.makeRuntime<never, void, never>()
    const status = document.querySelector("output")!
    const response = document.querySelector("pre")!
    const form = document.querySelector("form")!
    const message = document.querySelector("input")!
    const submit = document.querySelector("button")!
    const link = document.querySelector("a")!
    const details = document.querySelector("section")!
    const endpoint = document.querySelector("code")!
    const heading = document.querySelector("h1")!
    const title = heading.textContent

    if (location.search === "?live" || location.search === "?demo") {
      yield* mountLive(base, id, location.search === "?demo")
    }
    if (location.search === "?uploads") yield* mountUploads(base, client.session())

    function reportError(reason: string) {
      status.textContent = reason
      status.dataset.state = "error"
    }

    function check(text?: string) {
      submit.disabled = true
      status.textContent = "Waiting for a reply…"
      status.dataset.state = "pending"
      response.textContent = ""
      endpoint.textContent = `${text ? "POST" : "GET"} ${base.href}/example`

      const request = Effect.gen(function*() {
        if (text) return yield* client.echo({ payload: { message: text } })
        return yield* client.example()
      })

      run(request.pipe(
        Effect.match({
          onFailure: () => reportError("Request failed. Check the API and try again."),
          onSuccess: (result) => {
            if (result.id !== id) return reportError("Unexpected application. Check the route.")
            response.textContent = JSON.stringify(result, null, 2)
            status.textContent = "message" in result ? result.message : `${result.name} connected`
            status.dataset.state = "ready"
          }
        }),
        Effect.ensuring(Effect.sync(() => {
          submit.disabled = false
        }))
      ))
    }

    function renderRoute() {
      const started = performance.now()
      const show = location.pathname === "/request/details"
      form.hidden = show
      details.hidden = !show
      link.href = show ? "/" : "/request/details"
      link.textContent = show ? "Back to " + document.title : "Request details"
      heading.textContent = show ? "Request details" : title

      if (show) {
        const build = details.querySelector("span")!
        run(loadDetails.pipe(Effect.match({
          onSuccess: ({ revision }) => {
            build.textContent = revision
          },
          onFailure: () => {
            build.textContent = "Could not load this build. Refresh the page."
          }
        })))
      }

      telemetry.navigation(started)
    }

    yield* Effect.callback<void>((resume) => {
      const listeners = new AbortController()
      const signal = listeners.signal

      form.addEventListener("submit", (event) => {
        event.preventDefault()
        if (!submit.disabled) check(message.value.trim())
      }, { signal })

      link.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
        event.preventDefault()
        history.pushState(null, "", link.href)

        renderRoute()
        heading.focus()
      }, { signal })

      window.addEventListener("popstate", renderRoute, { signal })
      window.addEventListener("pagehide", (event) => {
        // A page kept in the back/forward cache resumes with the same DOM and listeners.
        if (!event.persisted) resume(Effect.void)
      }, { signal })

      renderRoute()
      check()

      return Effect.sync(() => listeners.abort())
    })
  },
  Effect.scoped,
  Effect.provide(FetchHttpClient.layer)
)
