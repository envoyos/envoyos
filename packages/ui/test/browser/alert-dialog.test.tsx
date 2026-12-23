import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogHoldAction,
  AlertDialogTitle
} from "../../src/alert-dialog.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const render = async () => {
  let confirmed = 0
  const confirm = () => {
    confirmed += 1
  }

  await act(async () =>
    mount(document.createElement("div")).render(
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>Erase everything?</AlertDialogTitle>
          <AlertDialogHoldAction onConfirm={confirm} />
        </AlertDialogContent>
      </AlertDialog>
    )
  )
  const hold = document.querySelector<HTMLButtonElement>("[data-phase]")!
  const status = () => document.querySelector("[role=status]")?.textContent

  return { hold, status, confirmed: () => confirmed }
}

describe("AlertDialogHoldAction", () => {
  it("confirms after two keyboard activations without a hold", async () => {
    const { hold, status, confirmed } = await render()

    await act(async () => hold.focus())
    await userEvent.keyboard("{Enter}")
    const armed = {
      confirmed: confirmed(),
      named: page.getByRole("button", { name: "Press again to confirm" }).query() === hold,
      status: status()
    }
    await userEvent.keyboard("{Enter}")

    assert.deepStrictEqual(
      [armed, confirmed(), status()],
      [{ confirmed: 0, named: true, status: "Press again to confirm" }, 1, "Done"]
    )
  })

  it("confirms on a second click from assistive technology", async () => {
    const { hold, confirmed } = await render()

    // A screen reader's or voice control's click has no pointer behind it, so its click count is 0.
    await act(async () => hold.click())
    const afterFirst = confirmed()
    await act(async () => hold.click())

    assert.deepStrictEqual([afterFirst, confirmed()], [0, 1])
  })

  it("disarms when focus leaves", async () => {
    const { hold } = await render()

    await act(async () => hold.focus())
    await act(async () => hold.click())
    await act(async () => hold.blur())

    assert.strictEqual(hold.dataset.phase, "idle")
  })

  it("cancels a hold when the window loses focus", async () => {
    const { hold, confirmed } = await render()

    await act(async () => {
      hold.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true, button: 0 }))
    })
    const holding = hold.dataset.phase
    await act(async () => window.dispatchEvent(new Event("blur")))

    assert.deepStrictEqual([holding, hold.dataset.phase, confirmed()], ["holding", "idle", 0])
  })

  it("ignores a quick pointer tap", async () => {
    const { hold, confirmed } = await render()

    await userEvent.click(hold)

    assert.deepStrictEqual([confirmed(), hold.dataset.phase], [0, "idle"])
  })
})

describe("AlertDialogAction", () => {
  it("calls the caller's onPointerDown beside its haptic", async () => {
    let pressed = 0
    await act(async () =>
      mount(document.createElement("div")).render(
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogTitle>Delete the run?</AlertDialogTitle>
            <AlertDialogAction onPointerDown={() => pressed++}>Delete</AlertDialogAction>
          </AlertDialogContent>
        </AlertDialog>
      )
    )

    await userEvent.click(page.getByRole("button", { name: "Delete" }))

    assert.strictEqual(pressed, 1)
  })
})
