import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { Avatar, AvatarGroup } from "../../src/avatar.tsx"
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

  it("sizes every avatar in a group and names the overflow chip", async () => {
    const host = document.createElement("div")
    await act(async () =>
      mount(host).render(
        <AvatarGroup size="sm" max={1}>
          <Avatar name="Mira Okafor" />
          <Avatar name="Jonah Pierce" />
          <Avatar name="Priya Nair" />
        </AvatarGroup>
      )
    )

    const mira = page.getByRole("img", { name: "Mira Okafor" }).element()

    // `sm` is size-7; the default `md` would be size-9.
    assert.isNotNull(mira.closest(".size-7"))
    assert.isNotNull(page.getByRole("img", { name: "2 more" }).query())
  })
})
