import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { NameCard } from "../../src/card.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("NameCard", () => {
  it("formats the count and agrees the label with it", async () => {
    const one = document.createElement("div")
    const many = document.createElement("div")
    await act(async () => {
      mount(one).render(<NameCard name="Home" count={1} />)
      mount(many).render(<NameCard name="Team" count={12000} />)
    })

    assert.include(one.textContent, "1member")
    assert.include(many.textContent, "12,000members")
  })
})
