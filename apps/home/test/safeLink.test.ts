/**
 * Tests which links a desktop shortcut may open.
 */
import { assert, it } from "@effect/vitest"

import { safeLink } from "../src/features/home/model/desktop.ts"

it("keeps only web links without credentials for desktop shortcuts", () => {
  assert.deepStrictEqual(
    [
      "https://example.com/notes",
      "http://192.168.1.4:8080",
      "javascript:alert(1)",
      "data:text/html,hi",
      "https://user:secret@example.com",
      "not a url"
    ].map(safeLink),
    ["https://example.com/notes", "http://192.168.1.4:8080/", "", "", "", ""]
  )
})
