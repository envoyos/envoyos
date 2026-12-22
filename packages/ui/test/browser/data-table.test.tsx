import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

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

const render = async () => {
  const host = document.createElement("div")
  await act(async () =>
    mount(host).render(
      <DataTable data={ROWS} columns={COLUMNS} getRowId={rowId} label="Rows" selectable rowLabel={rowName} />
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
})
