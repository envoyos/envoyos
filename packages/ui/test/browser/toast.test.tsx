import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { userEvent } from "vitest/browser"

import { HapticsProvider } from "../../src/haptics.tsx"
import { createToaster, Toaster } from "../../src/toast.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const render = async () => {
  const toaster = createToaster()
  await act(async () =>
    mount(document.createElement("div")).render(
      <HapticsProvider>
        <Toaster toaster={toaster} />
      </HapticsProvider>
    )
  )
  return toaster
}

describe("Toaster", () => {
  it("vibrates once when a success toast mounts", async () => {
    const toaster = await render()
    const original = navigator.vibrate
    let calls = 0
    navigator.vibrate = () => {
      calls += 1
      return true
    }
    try {
      await act(async () => {
        toaster.success("Invite sent")
      })
      assert.strictEqual(calls, 1)
    } finally {
      navigator.vibrate = original
    }
  })

  it("closes from its close button", async () => {
    const toaster = await render()
    await act(async () => {
      toaster("Link copied")
    })
    await userEvent.click(document.querySelector<HTMLElement>("button[aria-label=Close]")!)
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)))
    assert.isNull(document.querySelector("button[aria-label=Close]"))
  })
})
