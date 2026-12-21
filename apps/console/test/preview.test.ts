import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity"

import { previewQuery, type PreviewSource, previewSourceAtom } from "../src/atoms/preview.ts"

function query() {
  let requests = 0
  const live = Atom.make(Effect.sync(() => {
    requests++
    return "live"
  }))
  const atom = previewQuery(live, () => Effect.succeed("fixture"))

  return { atom, requests: () => requests }
}

const source: PreviewSource = {
  list: () => Effect.succeed([]),
  detail: () => Effect.succeed([]),
  write: () => () => Effect.void
}

it("a preview registry reads the fixture and never builds the live query", () => {
  const { atom, requests } = query()
  const registry = AtomRegistry.make()
  registry.set(previewSourceAtom, source)

  assert.deepStrictEqual(registry.get(atom), AsyncResult.success("fixture"))
  registry.refresh(atom)
  assert.strictEqual(requests(), 0)
})

it("a live registry reads the live query", () => {
  const { atom, requests } = query()
  const registry = AtomRegistry.make()

  assert.deepStrictEqual(registry.get(atom), AsyncResult.success("live"))
  assert.strictEqual(requests(), 1)
})
