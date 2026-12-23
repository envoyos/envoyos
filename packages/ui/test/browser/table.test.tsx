import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../src/table.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("Table", () => {
  // Safari drops the implicit roles once a stacked table changes `display`, so the roles must be in the markup.
  it("names every part's role in a stacked table", async () => {
    const host = document.createElement("div")
    host.style.width = "320px"
    await act(async () =>
      mount(host).render(
        <Table layout="stack" aria-label="Markets">
          <TableHeader>
            <TableRow>
              <TableHead>Asset</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell label="Asset">USDC</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
    )

    const roles = [...host.querySelectorAll("table, thead, tbody, tr, th, td")].map((node) => node.getAttribute("role"))

    assert.deepStrictEqual(roles, ["table", "rowgroup", "row", "columnheader", "rowgroup", "row", "cell"])
    assert.isNotNull(page.getByRole("table", { name: "Markets" }).query())
  })
})
