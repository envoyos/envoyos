/** Marking inbox messages read refreshes only the reads it changed. */
import { assert, it } from "@effect/vitest"
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { type AsyncResult, Atom, AtomRegistry } from "effect/reactivity"

import { deliveryHistoryAtom, inboxAtom, markRead } from "../../src/features/activity/atoms/inbox.ts"

const n1 = "00000000-0000-4000-8000-000000000001"
const n2 = "00000000-0000-4000-8000-000000000002"

// The atom runtime builds its own client, so a global layer is the only way to answer its requests.
const requests: Array<string> = []

Atom.runtime.addGlobalLayer(
  Layer.succeed(FetchHttpClient.Fetch, (input, init) => {
    const { pathname } = new URL(input instanceof Request ? input.url : String(input))
    requests.push((init?.method ?? "GET") + " " + pathname)
    const body = pathname === "/system/notifications"
      ? { items: [], next: null }
      : pathname.endsWith("/read")
      ? { count: 0 }
      : { id: pathname.split("/").at(-1), action: null, history: [] }

    return Promise.resolve(Response.json(body))
  })
)

const reads = (path: string) => requests.filter((request) => request === "GET " + path).length

it.effect("marking one message read refetches that message and the inbox, not another message", () =>
  Effect.gen(function*() {
    const registry = AtomRegistry.make()
    registry.set(apiConnectionAtom, { _tag: "Live", origin: "https://api.example.test" })
    const watched: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>> = [
      inboxAtom("all", ""),
      deliveryHistoryAtom(n1),
      deliveryHistoryAtom(n2)
    ]
    for (const atom of watched) registry.mount(atom)
    for (const atom of watched) yield* AtomRegistry.getResult(registry, atom)
    requests.length = 0

    registry.set(markRead(n1), undefined)
    yield* AtomRegistry.getResult(registry, markRead(n1), { suspendOnWaiting: true })
    for (const atom of watched) yield* AtomRegistry.getResult(registry, atom)

    assert.strictEqual(requests.filter((request) => request.startsWith("POST")).length, 1)
    assert.strictEqual(reads("/system/notifications/" + n1), 1)
    assert.strictEqual(reads("/system/notifications"), 1)
    assert.strictEqual(reads("/system/notifications/" + n2), 0)
  }))
