/**
 * Outbound HTTP retries only idempotent requests and identifies EnvoyOS to providers.
 */
import { assert, it } from "@effect/vitest"
import { platformVersion } from "@envoyos/protocol/Version"
import { Effect, Exit, Fiber } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { TestClock } from "effect/testing"

import * as OutboundHttp from "../src/OutboundHttp.ts"

// Fails the first `failures` calls the way fetch does when the connection drops, then answers 200.
const flaky = (failures: number) => {
  const agents: Array<string | null> = []
  const transport = async (_: RequestInfo | URL, init?: RequestInit) => {
    agents.push(new Headers(init?.headers).get("user-agent"))
    if (agents.length <= failures) throw new TypeError("fetch failed")
    return new Response("ok")
  }

  return { agents, transport }
}

const send = Effect.fnUntraced(
  function*(request: HttpClientRequest.HttpClientRequest, transport: ReturnType<typeof flaky>["transport"]) {
    const fiber = yield* HttpClient.execute(request).pipe(
      Effect.map((response) => response.status),
      Effect.provideService(FetchHttpClient.Fetch, transport),
      Effect.provide(OutboundHttp.layer),
      Effect.exit,
      Effect.forkChild
    )

    yield* TestClock.adjust("10 seconds")

    return yield* Fiber.join(fiber)
  }
)

it.effect.each(
  [
    { name: "retries a GET through two dropped connections", method: "GET", calls: 3, status: 200 },
    { name: "never repeats a POST after a dropped connection", method: "POST", calls: 1, status: undefined }
  ] as const
)("$name", ({ method, calls, status }) =>
  Effect.gen(function*() {
    const { agents, transport } = flaky(2)

    const exit = yield* send(HttpClientRequest.make(method)("https://example.test/resource"), transport)

    assert.strictEqual(agents.length, calls)
    assert.strictEqual(Exit.isSuccess(exit) ? exit.value : undefined, status)
  }))

it.effect("identifies EnvoyOS unless the caller names its own user agent", () =>
  Effect.gen(function*() {
    const { agents, transport } = flaky(0)

    yield* send(HttpClientRequest.get("https://example.test/a"), transport)
    yield* send(
      HttpClientRequest.get("https://example.test/b").pipe(HttpClientRequest.setHeader("user-agent", "Probe")),
      transport
    )

    assert.deepStrictEqual(agents, ["EnvoyOS/" + platformVersion, "Probe"])
  }))
