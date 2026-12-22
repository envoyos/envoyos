/** Refreshing reads while the page is visible. */
import { afterEach, assert, beforeEach, it, vi } from "@effect/vitest"
import { Effect } from "effect"
import { Atom, AtomRegistry } from "effect/reactivity"

import { refreshWhileVisible } from "../src/atoms/refreshPolicy.ts"

const page = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState })

function show(state: DocumentVisibilityState) {
  page.visibilityState = state
  page.dispatchEvent(new Event("visibilitychange"))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("document", page)
  page.visibilityState = "visible"
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function polled() {
  let reads = 0
  const source = Atom.make(Effect.sync(() => ++reads))
  const registry = AtomRegistry.make()
  registry.mount(source.pipe(refreshWhileVisible(() => "2 seconds")))

  return { reads: () => reads, registry }
}

it("refreshes on the interval while the page is visible", () => {
  const { reads, registry } = polled()

  vi.advanceTimersByTime(2000)

  assert.strictEqual(reads(), 2)
  registry.dispose()
})

it("makes no reads while hidden and refreshes at once when shown with stale data", () => {
  const { reads, registry } = polled()

  show("hidden")
  vi.advanceTimersByTime(10 * 60 * 1000)

  assert.strictEqual(reads(), 1)

  show("visible")
  vi.advanceTimersByTime(0)

  assert.strictEqual(reads(), 2)
  registry.dispose()
})
