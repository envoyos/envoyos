import { afterEach, assert, describe, it } from "@effect/vitest"
import { act, useState } from "react"
import { page, userEvent } from "vitest/browser"

import { type ReferenceOption, ReferencePicker } from "../../src/reference-picker.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const options = [
  { key: "envoyos://notes/note/1", title: "Trip plan", app: "Notes" },
  { key: "envoyos://tasks/task/2", title: "Book flights", app: "Tasks" }
]

describe("ReferencePicker", () => {
  it("passes the typed text to the search and the chosen result to the caller", async () => {
    const queries: Array<string> = []
    const chosen: Array<ReferenceOption> = []

    function Picker() {
      const [query, setQuery] = useState("")

      return (
        <ReferencePicker
          options={query ? options : []}
          query={query}
          onQueryChange={(next) => {
            queries.push(next)
            setQuery(next)
          }}
          onSelect={(option) => chosen.push(option)}
        />
      )
    }

    await act(async () => mount(document.createElement("div")).render(<Picker />))
    await userEvent.type(page.getByRole("combobox", { name: "Link a record" }), "fl")
    await userEvent.click(page.getByRole("option", { name: /Book flights/ }))

    assert.deepStrictEqual(queries.slice(0, 2), ["f", "fl"])
    assert.deepStrictEqual(chosen.map((option) => option.key), ["envoyos://tasks/task/2"])
  })

  // The kit's shared announcer is a second status region, outside the host, once a picker has spoken.
  it("shows a failed search with a retry, not an empty result", async () => {
    let retries = 0
    const host = document.createElement("div")
    await act(async () =>
      mount(host).render(
        <ReferencePicker
          options={[]}
          query="fl"
          onQueryChange={() => {}}
          onSelect={() => {}}
          error="Search is unavailable."
          onRetry={() => retries++}
        />
      )
    )
    await userEvent.click(page.getByRole("combobox", { name: "Link a record" }))

    assert.isNull(page.getByText("No records match").query())
    // Shown in the popup and said once in the status region.
    assert.strictEqual(page.getByText("Search is unavailable.").elements().length, 2)
    assert.strictEqual(
      page.elementLocator(host).getByRole("status").element().textContent,
      "Search is unavailable."
    )
    await userEvent.click(page.getByRole("button", { name: "Retry" }))
    assert.strictEqual(retries, 1)
  })

  it("announces the search state politely", async () => {
    const host = document.createElement("div")
    await act(async () =>
      mount(host).render(
        <ReferencePicker options={options} query="t" onQueryChange={() => {}} onSelect={() => {}} />
      )
    )

    assert.strictEqual(page.elementLocator(host).getByRole("status").element().textContent, "2 results")
  })
})
