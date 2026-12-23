/**
 * Tests where built-in search results open, for each host that answers a search.
 */
import { assert, it } from "@effect/vitest"

import { resultLinks } from "../../src/modules/workspace/ResultLinks.ts"

const apps = [{ id: "tide", host: "tide.example.com" }, { id: "notes", host: "notes.example.com" }]
const items = [
  { app: "tide", link: "/tide/storage/objects/file-1/content" },
  { app: "notes", link: "/notes/runs/run-1" },
  { app: "journal", link: "https://journal.example.com/entries/7" }
]

it("opens built-in results from the owner's search on each result's app host", () => {
  assert.deepStrictEqual(resultLinks(items, "system", apps, ":8443").map((item) => item.link), [
    "https://tide.example.com:8443/api/storage/objects/file-1/content",
    "https://notes.example.com:8443/api/runs/run-1",
    "https://journal.example.com/entries/7"
  ])
})

it("keeps an app's own results on its proxy and leaves the API host's routes as they are", () => {
  assert.deepStrictEqual(resultLinks(items, "tide", apps, "").map((item) => item.link), [
    "/api/storage/objects/file-1/content",
    "https://notes.example.com/api/runs/run-1",
    "https://journal.example.com/entries/7"
  ])
  assert.strictEqual(resultLinks(items, "api", apps, ""), items)
})
