import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { userEvent } from "vitest/browser"

import { ScheduleDialog, type ScheduleSlot } from "../../../../src/tide/suggestions/schedule-dialog.tsx"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Array<Root> = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

const HOUR = 3_600_000
// Whole hours a day and two days ahead, so the dialog, which reads the clock as it opens, finds them still to come.
const start = Math.ceil(Date.now() / HOUR) * HOUR
const SOONER: ScheduleSlot = { at: new Date(start + 24 * HOUR), activity: 3 }
const LATER: ScheduleSlot = { at: new Date(start + 48 * HOUR), activity: 1 }

const SLOTS = [SOONER, LATER]

const render = async (until: Date | null) => {
  const onSchedule = vi.fn()
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  roots.push(root)
  await act(async () =>
    root.render(
      <ScheduleDialog
        open
        onOpenChange={vi.fn()}
        slots={SLOTS}
        until={until}
        timeZone="UTC"
        onSchedule={onSchedule}
      />
    )
  )
  const slots = [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] fieldset button")]
  const button = (name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button")]
      .find((element) => element.textContent?.trim() === name)!
  return { onSchedule, slots, button }
}

describe("ScheduleDialog", () => {
  it("schedules at the best time picked", async () => {
    const { onSchedule, slots, button } = await render(null)

    await userEvent.click(slots[0]!)
    await userEvent.click(button("Schedule"))

    assert.deepStrictEqual(onSchedule.mock.calls, [[SOONER.at]])
  })

  it("schedules a reminder after the original expiry", async () => {
    const { slots, button, onSchedule } = await render(SOONER.at)
    await userEvent.click(slots[1]!)
    await userEvent.click(button("Schedule"))

    assert.deepStrictEqual(onSchedule.mock.calls, [[LATER.at]])
  })
})
