import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { StatusDistribution } from "../../src/status-distribution.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("StatusDistribution", () => {
  it("colors each segment from the app's status tokens", async () => {
    const host = document.createElement("div")
    host.style.setProperty("--status-running", "rgb(1, 2, 3)")
    host.style.setProperty("--status-waiting", "rgb(4, 5, 6)")

    await act(async () =>
      mount(host).render(
        <StatusDistribution
          label="Runs by status"
          items={[{ name: "running", kind: "running", count: 2 }, { name: "queued", kind: "waiting", count: 1 }]}
          selected={[]}
          toggle={() => undefined}
        />
      )
    )
    const bar = host.querySelector("[aria-hidden=true]")!

    assert.deepStrictEqual(
      [...bar.children].map((segment) => getComputedStyle(segment).backgroundColor),
      ["rgb(1, 2, 3)", "rgb(4, 5, 6)"]
    )
  })

  it("shows the caller's label in the legend", async () => {
    const host = document.createElement("div")

    await act(async () =>
      mount(host).render(
        <StatusDistribution
          label="Runs by status"
          items={[
            { name: "reconciling", label: "Needs your check", kind: "warning", count: 1 },
            { name: "timed_out", kind: "failed", count: 1 }
          ]}
          selected={[]}
          toggle={() => undefined}
        />
      )
    )

    assert.deepStrictEqual(
      [...host.querySelectorAll("button span.first-letter\\:uppercase")].map((span) => span.textContent),
      ["Needs your check", "timed out"]
    )
  })
})
