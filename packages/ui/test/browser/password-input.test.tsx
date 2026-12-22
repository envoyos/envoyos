import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { PasswordInput } from "../../src/password-input.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const descriptionOf = (input: HTMLInputElement) =>
  (input.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent)

describe("PasswordInput", () => {
  it("puts the caller's description and invalid state on the input", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <>
          <p id="rule">At least 12 characters</p>
          <PasswordInput aria-label="Password" aria-describedby="rule" aria-invalid name="secret" />
        </>
      )
    )
    const input = document.querySelector<HTMLInputElement>("input")!
    assert.deepStrictEqual(descriptionOf(input), ["At least 12 characters"])
    assert.strictEqual(input.getAttribute("aria-invalid"), "true")
    assert.strictEqual(input.name, "secret")
  })

  it("adds the Caps Lock badge to the description while Caps Lock is on", async () => {
    await act(async () => mount(document.createElement("div")).render(<PasswordInput aria-label="Password" />))
    const input = document.querySelector<HTMLInputElement>("input")!
    input.focus()
    assert.isNull(input.getAttribute("aria-describedby"))
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "A", bubbles: true, modifierCapsLock: true }))
    })
    assert.deepStrictEqual(descriptionOf(input), ["Caps Lock"])
  })
})
