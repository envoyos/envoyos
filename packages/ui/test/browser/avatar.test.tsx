import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { Avatar } from "../../src/avatar.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("Avatar", () => {
  it("exposes the fallback as an image named after the person", async () => {
    await act(async () => mount(document.createElement("div")).render(<Avatar name="Mira Okafor" />))
    assert.strictEqual(page.getByRole("img", { name: "Mira Okafor" }).elements().length, 1)
  })

  it("hides a decorative avatar from screen readers", async () => {
    await act(async () => mount(document.createElement("div")).render(<Avatar name="Mira Okafor" decorative />))
    assert.strictEqual(page.getByRole("img").elements().length, 0)
  })
})
