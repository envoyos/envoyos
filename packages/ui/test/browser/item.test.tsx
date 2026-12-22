import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { userEvent } from "vitest/browser"

import { Item, ItemLink } from "../../src/item.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("Item", () => {
  it("rings a row that is not interactive when its link has keyboard focus", async () => {
    const host = document.createElement("div")
    await act(async () => mount(host).render(<Item title={<ItemLink href="#ana">Ana Silva</ItemLink>} />))
    const item = host.querySelector<HTMLElement>("[data-slot=item]")!

    await userEvent.tab()

    assert.strictEqual(document.activeElement?.textContent, "Ana Silva")
    assert.notStrictEqual(getComputedStyle(item).boxShadow, "none")
  })
})
