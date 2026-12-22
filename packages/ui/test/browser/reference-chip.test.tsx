import { afterEach, assert, describe, it } from "@effect/vitest"
import { act, type ReactNode } from "react"
import { page } from "vitest/browser"

import { ReferenceChip } from "../../src/reference-chip.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const render = (element: ReactNode) => act(async () => mount(document.createElement("div")).render(element))

describe("ReferenceChip", () => {
  it("links a resolved record and names its app for screen readers", async () => {
    await render(<ReferenceChip state="ok" title="Trip plan" app="Notes" href="https://notes.example.org/n/1" />)

    const link = page.getByRole("link", { name: "Notes: Trip plan", exact: true }).query()
    assert.strictEqual(link?.getAttribute("href"), "https://notes.example.org/n/1")
  })

  it("shows why a record has no title, never a link", async () => {
    await render(
      <>
        <ReferenceChip state="loading" app="Notes" />
        <ReferenceChip state="denied" app="Notes" title="Secret" href="https://notes.example.org/n/2" />
        <ReferenceChip state="unavailable" app="Notes" />
      </>
    )

    const text = document.body.textContent ?? ""
    assert.include(text, "Loading")
    assert.include(text, "No access")
    assert.include(text, "Unavailable")
    assert.notInclude(text, "Secret")
    assert.isNull(page.getByRole("link").query())
  })
})
