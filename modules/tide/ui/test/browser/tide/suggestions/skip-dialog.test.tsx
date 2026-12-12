import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { userEvent } from "vitest/browser"

import { SkipDialog } from "../../../../src/tide/suggestions/skip-dialog.tsx"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Array<Root> = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

const render = async (onSkip: (feedback: unknown) => void) => {
  const anchor = document.body.appendChild(document.createElement("button"))
  const root = createRoot(anchor)
  roots.push(root)
  await act(async () => root.render(<SkipDialog anchor={anchor} open onOpenChange={vi.fn()} onSkip={onSkip} />))
  const button = (name: string) =>
    [...document.querySelectorAll("[role=dialog] button")].find((element) => element.textContent?.trim() === name)!
  return { button }
}

describe("SkipDialog", () => {
  it("offers the reasons in order", async () => {
    await render(vi.fn())

    assert.deepStrictEqual(
      [...document.querySelectorAll("[role=dialog] fieldset button")].map((element) => element.textContent?.trim()),
      [
        "Not my voice",
        "Wrong topic",
        "Wrong person",
        "Too late",
        "Already done",
        "Too salesy",
        "Too long",
        "Factually wrong",
        "Not now",
        "Other"
      ]
    )
  })

  it("two reasons and words: both, the reasons in the chips' order", async () => {
    const onSkip = vi.fn()
    const { button } = await render(onSkip)

    await userEvent.click(button("Too salesy"))
    await userEvent.click(button("Not my voice"))
    await userEvent.fill(document.querySelector("[role=dialog] textarea")!, "  I'd never say that.  ")
    await userEvent.click(button("Skip"))

    assert.deepStrictEqual(onSkip.mock.calls, [[{ reasons: ["notMyVoice", "tooSalesy"], note: "I'd never say that." }]])
  })

  it("a reason picked twice: unpicked", async () => {
    const onSkip = vi.fn()
    const { button } = await render(onSkip)

    await userEvent.click(button("Wrong topic"))
    await userEvent.click(button("Wrong topic"))
    await userEvent.click(button("Skip"))

    assert.deepStrictEqual(onSkip.mock.calls, [[{ reasons: [] }]])
  })

  it("nothing picked: a quick skip", async () => {
    const onSkip = vi.fn()
    const { button } = await render(onSkip)

    await userEvent.click(button("Skip"))

    assert.deepStrictEqual(onSkip.mock.calls, [[{ reasons: [] }]])
  })
})
