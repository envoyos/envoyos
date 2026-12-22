/** Marking inbox messages read refreshes only the reads it changed. */
import { assert, it } from "@effect/vitest"
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { Effect } from "effect"
import { type AsyncResult, type Atom, AtomRegistry } from "effect/reactivity"

import { deliveryHistoryAtom, inboxAtom, markRead } from "../../src/features/activity/atoms/inbox.ts"
import { answerWith, forgetRequests, reads, requests } from "../fixtures/Fetch.ts"

const n1 = "00000000-0000-4000-8000-000000000001"
const n2 = "00000000-0000-4000-8000-000000000002"

it.effect("marking one message read refetches that message and the inbox, not another message", () =>
  Effect.gen(function*() {
    answerWith((_method, pathname) =>
      pathname === "/system/notifications"
        ? { items: [], next: null }
        : pathname.endsWith("/read")
        ? { count: 0 }
        : { id: pathname.split("/").at(-1), action: null, history: [] }
    )

    const registry = AtomRegistry.make()
    registry.set(apiConnectionAtom, { _tag: "Live", origin: "https://api.example.test" })
    const watched: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>> = [
      inboxAtom("all", ""),
      deliveryHistoryAtom(n1),
      deliveryHistoryAtom(n2)
    ]
    for (const atom of watched) registry.mount(atom)
    for (const atom of watched) yield* AtomRegistry.getResult(registry, atom)
    forgetRequests()

    registry.set(markRead(n1), undefined)
    yield* AtomRegistry.getResult(registry, markRead(n1), { suspendOnWaiting: true })
    for (const atom of watched) yield* AtomRegistry.getResult(registry, atom)

    assert.strictEqual(requests.filter((request) => request.startsWith("POST")).length, 1)
    assert.strictEqual(reads("/system/notifications/" + n1), 1)
    assert.strictEqual(reads("/system/notifications"), 1)
    assert.strictEqual(reads("/system/notifications/" + n2), 0)
  }))
