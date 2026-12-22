/**
 * Reference atoms share one batched request and map every answer, including a failed request, to a chip state.
 */
import { assert, it } from "@effect/vitest"
import type { Resolution } from "@envoyos/sdk/References"
import type { Reference } from "@envoyos/sdk/Resource"
import { Effect } from "effect"
import { AtomRegistry } from "effect/reactivity"

import { make, view } from "../src/References.ts"

const answer = (reference: Reference): Resolution => ({
  reference,
  state: "ok",
  app: { name: "Notes", icon: "https://notes.example.org/icon.svg" },
  access: "read",
  title: "Note " + reference.id,
  url: "https://notes.example.org/n/" + reference.id
})

const note = (id: string) => ({ app: "notes", kind: "note", id })

it.live("resolves references read together in one request, each to its own chip", () =>
  Effect.gen(function*() {
    const batches: Array<ReadonlyArray<string>> = []
    const atoms = make((references) =>
      Effect.sync(() => {
        batches.push(references.map((reference) => reference.id))
        return references.map(answer)
      })
    )
    const registry = AtomRegistry.make()

    const [first, second] = yield* Effect.all(
      [note("a"), note("b")].map((reference) => AtomRegistry.getResult(registry, atoms.atom(reference))),
      { concurrency: "unbounded" }
    )

    assert.deepStrictEqual(batches, [["a", "b"]])
    assert.strictEqual(first.title, "Note a")
    assert.strictEqual(second.title, "Note b")
    assert.deepStrictEqual(view(registry.get(atoms.atom(note("a")))), {
      state: "ok",
      title: "Note a",
      app: "Notes",
      icon: "https://notes.example.org/icon.svg",
      href: "https://notes.example.org/n/a",
      stale: undefined
    })
  }))

it.live("shows loading before the answer and unavailable when the request fails", () =>
  Effect.gen(function*() {
    const atoms = make(() => Effect.fail("offline"))
    const registry = AtomRegistry.make()
    const atom = atoms.atom(note("a"))

    assert.deepStrictEqual(view(registry.get(atom)), { state: "loading" })

    yield* Effect.exit(AtomRegistry.getResult(registry, atom))
    assert.deepStrictEqual(view(registry.get(atom)), { state: "unavailable" })
  }))
