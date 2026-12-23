import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { userEvent } from "vitest/browser"

import { Calendar } from "../../src/calendar.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const slideFrom = (host: HTMLElement) =>
  getComputedStyle(host.querySelector("table")!.parentElement!).getPropertyValue("--calendar-from")

describe("Calendar", () => {
  it("slides the first earlier month in from the start without a starting month", async () => {
    const host = document.createElement("div")
    await act(async () => mount(host).render(<Calendar />))
    const [previous, next] = host.querySelectorAll("button")

    await userEvent.click(previous!)
    const back = slideFrom(host)
    await userEvent.click(next!)

    assert.deepStrictEqual([back, slideFrom(host)], ["-16px", "16px"])
  })
})
