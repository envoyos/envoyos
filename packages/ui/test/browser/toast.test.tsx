import { afterEach, assert, describe, it, vi } from "@effect/vitest"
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
    const vibrate = vi.spyOn(navigator, "vibrate")
    try {
      await act(async () => {
        toaster.success("Invite sent")
      })
      assert.strictEqual(vibrate.mock.calls.length, 1)
    } finally {
      vibrate.mockRestore()
    }
  })

  it("closes from its close button", async () => {
    const toaster = await render()
    await act(async () => {
      toaster("Link copied")
    })
    await userEvent.click(document.querySelector<HTMLElement>("button[aria-label=Close]")!)
    await vi.waitFor(() => assert.isNull(document.querySelector("button[aria-label=Close]")))
  })

  it("pops the icon in when a loading toast succeeds", async () => {
    const toaster = await render()
    const icon = () => document.querySelector<HTMLElement>("span[aria-hidden=true] > span")
    let id = ""
    await act(async () => {
      id = toaster.loading("Saving")
    })
    const loading = getComputedStyle(icon()!).animationName

    await act(async () => {
      toaster.update(id, { title: "Saved", type: "success" })
    })

    assert.deepStrictEqual([loading, getComputedStyle(icon()!).animationName], ["none", "pop-in"])
  })
})
