import { afterEach, assert, describe, it } from "@effect/vitest"
import { act, useState } from "react"
import { userEvent } from "vitest/browser"

import { ReorderList } from "../../src/reorder-list.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

function Columns() {
  const [order, setOrder] = useState(["Name", "Owner", "Status", "Due"])
  return (
    <ReorderList label="Columns" values={order} change={setOrder} name={(value) => value}>
      {(value, handle) => (
        <div>
          {handle}
          <span>{value}</span>
        </div>
      )}
    </ReorderList>
  )
}

describe("ReorderList", () => {
  it("keeps focus on the handle after a keyboard move", async () => {
    await act(async () => mount(document.createElement("div")).render(<Columns />))
    document.querySelector<HTMLElement>("button[aria-label='Reorder Name']")!.focus()
    await userEvent.keyboard("{ArrowDown}")
    await userEvent.keyboard("{ArrowDown}")
    const rows = Array.from(document.querySelectorAll("li"), (row) => row.textContent)
    assert.deepStrictEqual(rows, ["Owner", "Status", "Name", "Due"])
    assert.strictEqual(document.activeElement?.getAttribute("aria-label"), "Reorder Name")

    await userEvent.keyboard("{ArrowUp}")
    assert.deepStrictEqual(Array.from(document.querySelectorAll("li"), (row) => row.textContent), [
      "Owner",
      "Name",
      "Status",
      "Due"
    ])
    assert.strictEqual(document.activeElement?.getAttribute("aria-label"), "Reorder Name")
  })

  it("describes the handle with its keyboard hint", async () => {
    await act(async () => mount(document.createElement("div")).render(<Columns />))
    const handle = document.querySelector<HTMLElement>("button[aria-label='Reorder Name']")!
    const hint = document.getElementById(handle.getAttribute("aria-describedby") ?? "")
    assert.strictEqual(hint?.textContent, "Drag or use the up and down arrow keys.")
  })
})
