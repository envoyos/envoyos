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
})
