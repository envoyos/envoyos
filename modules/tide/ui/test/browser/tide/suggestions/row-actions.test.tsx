import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import type { SuggestionStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { userEvent } from "vitest/browser"

import { RowActions } from "../../../../src/tide/suggestions/row-actions.tsx"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Array<Root> = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

const HANDLERS = {
  onKeep: vi.fn(),
  onSchedule: vi.fn(),
  onUnschedule: vi.fn(),
  onPosted: vi.fn(),
  onEdit: vi.fn(),
  onNote: vi.fn(),
  onSkip: vi.fn()
}

/** The menu's items, in order, once ⋯ opens it. */
const itemsOf = async (status: SuggestionStatus, withdrawn?: { readonly why: string }) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  roots.push(root)
  await act(async () =>
    root.render(
      <RowActions text="Typed errors." href="https://x.com" status={status} withdrawn={withdrawn} {...HANDLERS} />
    )
  )
  await userEvent.click(host.querySelector<HTMLElement>("[aria-label='More actions']")!)
  return [...document.querySelectorAll("[role=menuitem]")].map((element) => element.textContent?.trim())
}

describe("RowActions", () => {
  it("a proposed suggestion offers every move", async () => {
    assert.deepStrictEqual(await itemsOf("proposed"), [
      "Open in X",
      "Schedule…",
      "Keep for later",
      "I posted it",
      "Edit",
      "Note for your agent",
      "Copy text",
      "Skip…"
    ])
  })

  it("a kept suggestion offers no Keep", async () => {
    assert.deepStrictEqual(await itemsOf("kept"), [
      "Open in X",
      "Schedule…",
      "I posted it",
      "Edit",
      "Note for your agent",
      "Copy text",
      "Skip…"
    ])
  })

  it("a scheduled suggestion offers Unschedule, not Schedule", async () => {
    assert.deepStrictEqual(await itemsOf("scheduled"), [
      "Open in X",
      "Unschedule",
      "I posted it",
      "Edit",
      "Note for your agent",
      "Copy text",
      "Skip…"
    ])
  })

  it("a withdrawn suggestion shows why and no moves", async () => {
    assert.deepStrictEqual(await itemsOf("withdrawn", { why: "the post was deleted" }), [
      "Withdrawn: the post was deleted",
      "Open in X",
      "Copy text"
    ])
  })
})
