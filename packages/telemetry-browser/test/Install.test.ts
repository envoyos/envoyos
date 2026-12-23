// @vitest-environment happy-dom
/**
 * How installed browser telemetry reports caught render errors and what is left when the page is hidden.
 */
import { assert, it } from "@effect/vitest"
import { install } from "@envoyos/telemetry-browser/BrowserTelemetry"
import * as CaughtErrors from "@envoyos/telemetry-browser/CaughtErrors"
import * as Requests from "@envoyos/telemetry-browser/Requests"
import { Deferred, Effect } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

interface Body {
  readonly events: ReadonlyArray<{ readonly _tag: string; readonly type?: string }>
  readonly dropped?: number
}

// Records each batch body. A request answers only once `release` completes, so a send stays busy.
const transport = (bodies: Array<Body>, release: Deferred.Deferred<void>) =>
  HttpClient.make((request) =>
    Effect.gen(function*() {
      const body = request.body
      if (body._tag === "Uint8Array") bodies.push(JSON.parse(new TextDecoder().decode(body.body)))

      yield* Deferred.await(release)
      return HttpClientResponse.fromWeb(request, new Response("{}", { status: 202 }))
    })
  )

const hide = () => {
  // oxlint-disable-next-line landmines/no-test-doubles -- happy-dom reports every document as visible.
  Object.defineProperty(document, "hidden", { configurable: true, value: true })
  document.dispatchEvent(new Event("visibilitychange"))
}

it.effect("reports a render error React caught before telemetry loaded", () =>
  Effect.gen(function*() {
    const bodies: Array<Body> = []
    const release = yield* Deferred.make<void>()
    const caught = CaughtErrors.make()

    caught.report(new TypeError("boundary"))

    yield* install(new URL("https://api.example/system"), "r1", Effect.succeed({}), Requests.make(), caught).pipe(
      Effect.provideService(HttpClient.HttpClient, transport(bodies, release))
    )
    yield* Effect.yieldNow

    assert.deepStrictEqual(bodies.map((body) => body.events), [[{ _tag: "error", type: "TypeError" }]])
  }).pipe(Effect.scoped))

it.effect("sends every pending event when the page is hidden, even while a batch is in flight", () =>
  Effect.gen(function*() {
    const bodies: Array<Body> = []
    const release = yield* Deferred.make<void>()
    const caught = CaughtErrors.make()

    yield* install(new URL("https://api.example/system"), "r1", Effect.succeed({}), Requests.make(), caught).pipe(
      Effect.provideService(HttpClient.HttpClient, transport(bodies, release))
    )
    yield* Effect.yieldNow

    // The first error starts a send that stays in flight. The next 40 fill the queue past its 32 events.
    for (let index = 0; index < 41; index++) caught.report(new RangeError("render " + index))
    yield* Effect.yieldNow
    hide()
    yield* Effect.yieldNow

    assert.deepStrictEqual(bodies.map((body) => body.events.length), [1, 16, 16])
    assert.strictEqual(bodies[1]!.dropped, 8)
  }).pipe(Effect.scoped))
