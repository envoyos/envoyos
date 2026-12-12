import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import type { Angle } from "@envoyos/tide-domain/ask/Angles"
import { act, useCallback, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { userEvent } from "vitest/browser"

import { AngleCard } from "../../../../src/tide/ask/angle-card.tsx"
import { ACCOUNT } from "../../../fixtures/suggestions.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Array<Root> = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

const ANGLE: Angle = {
  id: "call_1:0",
  kind: "reply",
  text: "Same here. The boring fix moved the number.",
  why: "Agrees, then adds"
}

const NOTHING = () => undefined
const onUse = vi.fn()

describe("AngleCard", () => {
  it("Use passes the angle", async () => {
    const host = document.body.appendChild(document.createElement("div"))
    const root = createRoot(host)
    roots.push(root)
    await act(async () =>
      root.render(
        <AngleCard
          angle={ANGLE}
          account={ACCOUNT}
          onUse={onUse}
          onKeep={NOTHING}
          onEdit={NOTHING}
        />
      )
    )

    await userEvent.click([...host.querySelectorAll("button")].find((button) => button.textContent === "Use")!)

    assert.deepStrictEqual(onUse.mock.calls, [[ANGLE]])
  })

  it("shows kept after Keep", async () => {
    function Kept() {
      const [kept, setKept] = useState(false)
      const keep = useCallback(() => setKept(true), [])
      return (
        <AngleCard
          angle={ANGLE}
          account={ACCOUNT}
          onUse={NOTHING}
          onKeep={keep}
          onEdit={NOTHING}
          kept={kept}
        />
      )
    }
    const host = document.body.appendChild(document.createElement("div"))
    const root = createRoot(host)
    roots.push(root)
    await act(async () => root.render(<Kept />))

    await userEvent.click([...host.querySelectorAll("button")].find((button) => button.textContent === "Keep")!)

    const keep = [...host.querySelectorAll("button")].find((button) => button.textContent?.startsWith("Kep"))
    assert.deepStrictEqual([keep?.textContent, keep?.disabled], ["Kept", true])
  })
  it("offers no Keep without onKeep, and says why", async () => {
    const host = document.body.appendChild(document.createElement("div"))
    const root = createRoot(host)
    roots.push(root)
    await act(async () =>
      root.render(
        <AngleCard angle={ANGLE} account={ACCOUNT} onUse={NOTHING} onEdit={NOTHING} keepNote="Keep needs the post." />
      )
    )

    const buttons = [...host.querySelectorAll("button")].map((button) => button.textContent)
    assert.deepStrictEqual([buttons, host.textContent?.includes("Keep needs the post.")], [["Use", "Edit"], true])
  })
})
