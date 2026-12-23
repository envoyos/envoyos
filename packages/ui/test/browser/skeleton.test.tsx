import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { Skeleton } from "../../src/skeleton.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const render = (loading: boolean) =>
  act(async () =>
    mount(document.createElement("div")).render(
      <Skeleton loading={loading} label="Loading profile">
        <p>Ada Lovelace</p>
        <button type="button">Follow</button>
      </Skeleton>
    )
  )

describe("Skeleton", () => {
  it("draws bars in the content's shape and reads only its label while loading", async () => {
    await render(true)

    const text = getComputedStyle(document.querySelector("p")!)
    const button = getComputedStyle(document.querySelector("button")!)

    assert.deepStrictEqual(
      {
        status: page.getByRole("status").query()?.textContent,
        hidden: page.getByRole("button", { name: "Follow" }).query(),
        color: text.color,
        bar: text.textDecorationLine,
        block: button.backgroundColor !== "rgba(0, 0, 0, 0)"
      },
      { status: "Loading profile", hidden: null, color: "rgba(0, 0, 0, 0)", bar: "line-through", block: true }
    )
  })

  it("shows the content as is once loaded", async () => {
    await render(false)

    assert.deepStrictEqual(
      {
        status: page.getByRole("status").query(),
        button: page.getByRole("button", { name: "Follow" }).query() !== null,
        bar: getComputedStyle(document.querySelector("p")!).textDecorationLine
      },
      { status: null, button: true, bar: "none" }
    )
  })
})
