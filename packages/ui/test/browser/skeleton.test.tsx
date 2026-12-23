import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { Skeleton } from "../../src/skeleton.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

// Queries stay inside the test's host, because another file's tree (a toast region, for one) can also be a status.
const render = async (loading: boolean) => {
  const host = document.createElement("div")

  await act(async () =>
    mount(host).render(
      <Skeleton loading={loading} label="Loading profile">
        <p>Ada Lovelace</p>
        <button type="button">Follow</button>
      </Skeleton>
    )
  )

  return page.elementLocator(host)
}

describe("Skeleton", () => {
  it("draws bars in the content's shape and reads only its label while loading", async () => {
    const view = await render(true)

    const text = getComputedStyle(view.element().querySelector("p")!)
    const button = getComputedStyle(view.element().querySelector("button")!)

    assert.deepStrictEqual(
      {
        status: view.getByRole("status").query()?.textContent,
        hidden: view.getByRole("button", { name: "Follow" }).query(),
        color: text.color,
        bar: text.textDecorationLine,
        block: button.backgroundColor !== "rgba(0, 0, 0, 0)"
      },
      { status: "Loading profile", hidden: null, color: "rgba(0, 0, 0, 0)", bar: "line-through", block: true }
    )
  })

  it("shows the content as is once loaded", async () => {
    const view = await render(false)

    assert.deepStrictEqual(
      {
        status: view.getByRole("status").query(),
        button: view.getByRole("button", { name: "Follow" }).query() !== null,
        bar: getComputedStyle(view.element().querySelector("p")!).textDecorationLine
      },
      { status: null, button: true, bar: "none" }
    )
  })
})
