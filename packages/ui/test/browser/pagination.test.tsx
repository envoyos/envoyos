import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { Pagination } from "../../src/pagination.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("Pagination", () => {
  it("keeps its width inside a centring flex row", async () => {
    const host = document.createElement("div")
    host.style.display = "inline-flex"
    host.style.justifyContent = "center"

    await act(async () => mount(host).render(<Pagination pageCount={240} defaultPage={240} />))
    const nav = host.querySelector("nav")!

    assert.isAbove(nav.getBoundingClientRect().width, 200)
  })
})
