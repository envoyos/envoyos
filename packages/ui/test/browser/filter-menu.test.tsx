import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { FilterMenu } from "../../src/filter-menu.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const options = [{ value: "in_progress", label: "In progress" }, { value: "done", label: "Done" }]

const triggerName = async (value: ReadonlyArray<string>) => {
  await act(async () =>
    mount(document.createElement("div")).render(
      <FilterMenu label="Status" all="All" options={options} value={value} onValueChange={() => undefined} />
    )
  )
  const name = page.getByRole("button").element().getAttribute("aria-label")
  await unmountAll()
  return name
}

describe("FilterMenu", () => {
  it("announces the selected option labels", async () => {
    assert.deepStrictEqual(
      [await triggerName(["in_progress"]), await triggerName([])],
      ["Status, In progress", "Status, All"]
    )
  })
})
