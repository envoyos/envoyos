/**
 * How the app runtime shares reads, scopes capabilities and follows grant changes.
 */
import { assert, it, vi } from "@effect/vitest"
import { Invalid } from "@envoyos/sdk/Errors"
import { PrincipalId } from "@envoyos/sdk/Identifiers"
import { Deferred, Effect, Fiber, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { AtomRegistry } from "effect/reactivity"
import { TestClock } from "effect/testing"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { subscribe } from "../src/Live.ts"
import { createRuntime, useCapability, useSession } from "../src/Runtime.tsx"

it.effect("loader and screen share a read until a newer resource revision arrives", () => Effect.gen(function*() {
  const scope = { principal: "owner", app: "studio", grantRevision: "1" }
  const runtime = createRuntime(scope)
  let calls = 0
  const query = runtime.query("file", () => Effect.sync(() => ++calls))
  const route = query("report")
  const release = runtime.registry.mount(route.atom)

  assert.strictEqual(yield* route.preload, 1)
  assert.strictEqual(yield* query("report").preload, 1)

  route.invalidate(2)
  route.invalidate(2)
  assert.strictEqual(yield* route.preload, 2)
  assert.strictEqual(calls, 2)

  route.invalidate()
  assert.strictEqual(yield* route.preload, 3)

  route.invalidate(1)
  assert.strictEqual(yield* route.preload, 4)

  release()
  runtime.revoke()

  assert.isTrue((yield* Effect.exit(route.preload))._tag === "Failure")
}))

it.effect("revoking the grant interrupts a pending write", () => Effect.gen(function*() {
  const runtime = createRuntime({ principal: "owner", app: "studio", grantRevision: "1" })
  const started = yield* Deferred.make<string>()
  const stopped = yield* Deferred.make<void>()

  const command = runtime.mutation((name: string) =>
    Deferred.succeed(started, name).pipe(
      Effect.andThen(Effect.never),
      Effect.onInterrupt(() => Deferred.succeed(stopped, undefined))
    )
  )

  runtime.registry.mount(command.atom)
  runtime.registry.set(command.atom, "report")

  assert.strictEqual(yield* Deferred.await(started), "report")

  runtime.revoke()

  yield* Deferred.await(stopped)
}))

it.effect("successful commands refresh the current grant immediately and failures leave the view alone", () =>
  Effect.gen(function*() {
    const runtime = createRuntime({ app: "journal", principal: "owner", grantRevision: "1" })
    const other = createRuntime({ app: "journal", principal: "guest", grantRevision: "1" })
    let reads = 0
    const entries = runtime.query("entries", () => Effect.sync(() => ++reads))("")
    const save = (valid: boolean) => valid ? Effect.succeed("saved") : Effect.fail(new Invalid())
    const command = runtime.mutation(save, [entries])
    assert.throws(() => other.mutation(save, [entries]), Error)

    runtime.registry.mount(entries.atom)
    runtime.registry.mount(command.atom)
    assert.strictEqual(yield* entries.preload, 1)

    runtime.registry.set(command.atom, true)
    assert.strictEqual(yield* AtomRegistry.getResult(runtime.registry, command.atom), "saved")
    assert.strictEqual(yield* entries.preload, 2)

    runtime.registry.set(command.atom, false)
    assert.instanceOf(yield* Effect.flip(AtomRegistry.getResult(runtime.registry, command.atom)), Invalid)
    assert.strictEqual(yield* entries.preload, 2)
    runtime.revoke()
    other.revoke()
  }))

it("exposes capabilities only inside the matching actor's active grant", () => {
  const writer = PrincipalId.make("5d1c0b9a-8e7f-4a6b-9c5d-4e3f2a1b0c9d")
  const grant = {
    app: "journal",
    principal: writer,
    grantRevision: "2",
    session: { actor: { id: writer, kind: "guest", fresh: true }, csrf: "proof" },
    capabilities: { "ai.generate": { _tag: "QuotaExceeded" } }
  } as const
  assert.throws(() => createRuntime({ ...grant, principal: "owner" }), Error)
  const runtime = createRuntime(grant)

  function Feature() {
    return [useSession()?.actor.id, useCapability("ai.generate")._tag, useCapability("contacts.read")._tag].join("/")
  }

  const page = createElement(runtime.Boundary, { denied: "expired", children: createElement(Feature) })
  assert.strictEqual(renderToStaticMarkup(page), writer + "/QuotaExceeded/NotConfigured")
  runtime.revoke()
  assert.strictEqual(renderToStaticMarkup(page), "expired")
})

it.effect("a closed stream reconnects after a gateway outage and stops when the session is revoked", () =>
  Effect.gen(function*() {
    const statuses: Array<string> = []
    let checks = 0
    class Source {
      static CLOSED = 2
      readyState = 2
      onerror?: () => void
      constructor() {
        queueMicrotask(() => this.onerror?.())
      }
      close() {}
    }
    vi.stubGlobal("window", new EventTarget())
    vi.stubGlobal("EventSource", Source)
    try {
      const stream = yield* subscribe({
        app: "journal",
        principal: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        baseUrl: "https://api.example.org/journal",
        onStatus: (value) => statuses.push(value)
      }).pipe(
        Stream.runCollect,
        Effect.provide(FetchHttpClient.layer),
        Effect.provideService(FetchHttpClient.Fetch, async () => {
          checks++
          if (checks === 1) return new Response("Bad gateway", { status: 502 })
          if (checks === 2) {
            return Response.json({
              actor: { id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", kind: "owner", fresh: true },
              csrf: "proof"
            })
          }
          return Response.json({ _tag: "Unauthorized" }, { status: 401 })
        }),
        Effect.forkChild
      )
      yield* TestClock.adjust("5 seconds")
      assert.deepStrictEqual(statuses, ["connecting", "disconnected", "connecting", "disconnected", "revoked"])
      assert.deepStrictEqual(yield* Fiber.join(stream), [{ revoked: true }])
    } finally {
      vi.unstubAllGlobals()
    }
  }))
