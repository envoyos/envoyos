import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { Alert } from "../../src/alert.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("Alert", () => {
  it("is not a live region unless asked", async () => {
    const host = document.createElement("div")
    await act(async () =>
      mount(host).render(
        <>
          <Alert tone="warning" title="Backups are paused" />
          <Alert tone="danger" title="The server is offline" announce />
          <Alert tone="info" title="A new version is ready" announce />
        </>
      )
    )

    const roles = [...host.children].map((alert) => alert.getAttribute("role"))

    assert.deepStrictEqual(roles, [null, "alert", "status"])
  })
})
