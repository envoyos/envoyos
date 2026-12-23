/**
 * Tests that the usage date range follows the UTC day in a Console left open.
 */
import { afterEach, assert, it, vi } from "@effect/vitest"
import { AtomRegistry } from "effect/reactivity"

import { rangeStart, utcDayAtom } from "../../src/features/intelligence/atoms/usage.ts"

afterEach(() => {
  vi.useRealTimers()
})

it("moves the range start at UTC midnight", () => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 22, 23, 59, 59) })
  const registry = AtomRegistry.make()
  const release = registry.mount(utcDayAtom)

  assert.strictEqual(rangeStart(7, registry.get(utcDayAtom)), Date.UTC(2026, 11, 16))

  vi.advanceTimersByTime(1000)

  assert.strictEqual(rangeStart(7, registry.get(utcDayAtom)), Date.UTC(2026, 11, 17))
  release()
})
