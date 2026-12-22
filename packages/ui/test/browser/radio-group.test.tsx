import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { userEvent } from "vitest/browser"

import { RadioCard, RadioGroup } from "../../src/radio-group.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("RadioCard", () => {
  it("shows the focus ring on the checked card", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <RadioGroup defaultValue="team" aria-label="Plan">
          <RadioCard value="solo" title="Solo" />
          <RadioCard value="team" title="Team" />
        </RadioGroup>
      )
    )
    await userEvent.keyboard("{Tab}")
    const checked = document.activeElement as HTMLElement
    assert.strictEqual(checked.getAttribute("aria-checked"), "true")
    // The focus ring is the 3px outer ring of --shadow-focus, drawn beside the checked card's inset ring once the
    // shadow transition settles.
    await vi.waitFor(() => assert.include(getComputedStyle(checked).boxShadow, "0px 0px 0px 3px"))
  })
})
