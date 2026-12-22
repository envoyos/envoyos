import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { Switch } from "../../src/switch.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("Switch", () => {
  it("moves the checked thumb left in right-to-left text", async () => {
    const host = document.createElement("div")
    host.dir = "rtl"
    await act(async () => mount(host).render(<Switch defaultChecked aria-label="Sync" />))
    const track = host.querySelector("[role=switch]")!.getBoundingClientRect()
    const thumb = host.querySelector("[role=switch] > *")!.getBoundingClientRect()
    // The thumb mounts checked, so no transition runs before the measurement.
    assert.isBelow(thumb.left + thumb.width / 2, track.left + track.width / 2)
  })
})
