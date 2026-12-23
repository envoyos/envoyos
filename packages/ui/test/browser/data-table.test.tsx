import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { cdp, page, userEvent } from "vitest/browser"

import { DataTable, dataTableColumns } from "../../src/data-table/index.ts"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

interface Row {
  readonly id: string
  readonly name: string
}

const COLUMNS = [dataTableColumns<Row>().accessor("name", { header: "Name" })]
const ROWS: ReadonlyArray<Row> = [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }, { id: "c", name: "Gamma" }]
const rowId = (row: Row) => row.id
const rowName = (row: Row) => row.name

const render = async (props: { readonly loading?: boolean } = {}) => {
  const host = document.createElement("div")
  await act(async () =>
    mount(host).render(
      <DataTable
        data={ROWS}
        columns={COLUMNS}
        getRowId={rowId}
        label="Rows"
        selectable
        rowLabel={rowName}
        loading={props.loading ?? false}
      />
    )
  )
  const table = host.querySelector<HTMLElement>("section[aria-label=Rows]")!

  return { host, table }
}

describe("DataTable", () => {
  it("names each row checkbox after the row", async () => {
    await render()

    assert.isNotNull(page.getByRole("checkbox", { name: "Select Alpha", exact: true }).query())
    assert.isNotNull(page.getByRole("checkbox", { name: "Select Beta", exact: true }).query())
  })

  it("moves focus to the next row on J", async () => {
    const { host, table } = await render()

    await act(async () => table.focus())
    await userEvent.keyboard("j")
    await userEvent.keyboard("j")

    assert.strictEqual(document.activeElement, host.querySelector("tbody tr[data-row-index='1']"))
  })

  it("starts again from the first row after a sort", async () => {
    const { host, table } = await render()

    await act(async () => table.focus())
    await userEvent.keyboard("j")
    await userEvent.keyboard("j")
    await userEvent.click(page.getByRole("button", { name: "Name" }).element())
    await userEvent.keyboard("j")

    assert.strictEqual(document.activeElement, host.querySelector("tbody tr[data-row-index='0']"))
  })

  it("keeps focus in the table when the bulk bar closes", async () => {
    const { host, table } = await render()

    await userEvent.click(page.getByRole("checkbox", { name: "Select Alpha" }).element())
    host.querySelector<HTMLElement>("[aria-label='Clear selection']")!.focus()
    await userEvent.keyboard("{Enter}")
    await vi.waitFor(() => assert.isNull(host.querySelector("[aria-label='Clear selection']")))

    assert.strictEqual(document.activeElement, table)
  })

  it("ignores letter keys while the pointer only hovers over it", async () => {
    const { host } = await render()

    await userEvent.hover(host.querySelector("tbody tr")!)
    await userEvent.keyboard("j")
    await userEvent.keyboard("x")

    assert.strictEqual(document.activeElement, document.body)
    assert.isFalse(
      page.getByRole("checkbox", { name: "Select Alpha" }).element().matches(":checked, [aria-checked=true]")
    )
  })

  it("announces the row count after a search and the count after a selection", async () => {
    const { host } = await render()
    const status = host.querySelector("[role=status]")!

    assert.strictEqual(status.textContent, "")

    await userEvent.type(page.getByRole("searchbox").element(), "a")
    await vi.waitFor(() => assert.strictEqual(status.textContent, "3 rows"))

    await userEvent.click(page.getByRole("checkbox", { name: "Select Beta" }).element())
    await vi.waitFor(() => assert.strictEqual(status.textContent, "1 selected"))
  })

  it("gives the row count and each row's position, counting the header", async () => {
    const { host } = await render()

    assert.strictEqual(host.querySelector("table")!.getAttribute("aria-rowcount"), "4")
    assert.strictEqual(host.querySelector("tbody tr[data-row-index='2']")!.getAttribute("aria-rowindex"), "4")
  })

  it("marks a loading table busy and hides its placeholder rows", async () => {
    const { host } = await render({ loading: true })

    assert.strictEqual(host.querySelector("table")!.getAttribute("aria-busy"), "true")
    // Only the header row is left for a screen reader.
    assert.lengthOf(page.getByRole("row").elements(), 1)
    assert.strictEqual(host.querySelector("[role=status]")!.textContent, "Loading rows")
  })

  it("draws an outline around the focused row in forced colors", async () => {
    const { host, table } = await render()
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] })

    try {
      await act(async () => table.focus())
      await userEvent.keyboard("j")
      const style = getComputedStyle(host.querySelector("tbody tr[data-row-index='0']")!)

      assert.strictEqual(style.outlineStyle, "solid")
      assert.strictEqual(style.outlineWidth, "2px")
    } finally {
      await session.send("Emulation.setEmulatedMedia", { features: [] })
    }
  })
})
