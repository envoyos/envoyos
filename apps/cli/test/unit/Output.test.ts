/**
 * Tests table, line and JSON rendering of CLI output.
 */
import { assert, it } from "@effect/vitest"

import { render } from "../../src/Output.ts"

it("prints records as an aligned table and one record as lines unless JSON is requested", () => {
  assert.strictEqual(render([{ id: "a", name: "b" }], { json: false }), "id  name\na   b")

  const rows = [{ id: "a", name: "b" }, { id: "longer", name: "c", note: { kept: true } }]
  assert.deepStrictEqual(render(rows, { json: false }).split("\n"), [
    "id      name  note",
    "a       b",
    "longer  c     {\"kept\":true}"
  ])

  assert.strictEqual(
    render({ status: "ready", host: "example.org" }, { json: false }),
    "status: ready\nhost: example.org"
  )
  assert.strictEqual(
    render({ active: "demo", entries: [{ name: "demo" }] }, { json: false }),
    "active: demo\nentries: [{\"name\":\"demo\"}]"
  )
  assert.strictEqual(render(rows, { json: true }), JSON.stringify(rows))
})
