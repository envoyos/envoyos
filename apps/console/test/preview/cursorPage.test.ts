/** Preview lists answer an unknown cursor as the server does, never with the first page again. */
import { assert, it } from "@effect/vitest"

import { cursorPage, knownCursor } from "../../src/preview/server/cursorPage.ts"

const rows = ["e", "d", "c", "b", "a"].map((id) => ({ id }))
const byId = (row: { readonly id: string }) => row.id

it("pages after a known cursor and says whether a cursor is known", () => {
  assert.deepStrictEqual(cursorPage(rows, "d", 2, byId), { items: [{ id: "c" }, { id: "b" }], next: "b" })
  assert.isTrue(knownCursor(rows, undefined, byId))
  assert.isTrue(knownCursor(rows, "c", byId))
  assert.isFalse(knownCursor(rows, "gone", byId))
})

it("pages past a deleted row by key instead of serving the first page again", () => {
  // Newest first: a row follows the cursor when its id is smaller.
  const page = cursorPage(rows, "cc", 2, byId, (row, before) => row.id < before)

  assert.deepStrictEqual(page, { items: [{ id: "c" }, { id: "b" }], next: "b" })
  assert.deepStrictEqual(cursorPage(rows, "0", 2, byId, (row, before) => row.id < before), { items: [], next: null })
})
