import { assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { userEvent } from "vitest/browser"

import { type CalendarPost, PostCalendar } from "../../../src/tide/calendar/post-calendar.tsx"
import { LAYOUT_CSS } from "../../fixtures/layout.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
document.head.append(Object.assign(document.createElement("style"), { textContent: LAYOUT_CSS }))

const DAY = new Date(2026, 11, 10)
const NINE: CalendarPost = {
  id: "post",
  accountId: "account",
  at: new Date(2026, 11, 10, 9).getTime(),
  state: "scheduled",
  text: "Launch thread",
  original: true
}
// A day view of 08:00 to 12:00 holding one post at 09:00
const CALENDAR = {
  posts: [NINE],
  drafts: [],
  accounts: [{ id: "account", handle: "envoy_builds", color: "#2f6fed" }],
  date: DAY,
  view: "day",
  phone: false,
  shortcuts: false,
  dayStartHour: 8,
  dayEndHour: 12,
  onSchedule: () => Promise.resolve(),
  onUnschedule: () => Promise.resolve()
} as const

// A week far from today, so a placement starts at 09:00 whatever the clock says
const LATER = new Date(2030, 0, 8)
const DRAFTS = [{ id: "draft", accountId: "account", text: "Typed errors are documentation", original: true }]
const NO_POSTS: ReadonlyArray<never> = []
const settle = () => Promise.resolve()

describe("PostCalendar", () => {
  it.each([false, true])("opens on three days starting with the selected date (phone %s)", async (phone) => {
    const host = document.body.appendChild(document.createElement("div"))
    const root = createRoot(host)
    const { view: _view, ...props } = CALENDAR
    try {
      await act(async () => root.render(<PostCalendar {...props} phone={phone} onMove={settle} />))
      assert.deepStrictEqual(
        Array.from(
          host.querySelectorAll<HTMLElement>("[data-day]"),
          (column) => new Date(Number(column.dataset.day)).getDate()
        ),
        [10, 11, 12]
      )
    } finally {
      await act(async () => root.unmount())
      host.remove()
    }
  })

  it("a post dragged an hour and a half down snaps to 10:30 and is moved there", async () => {
    const onMove = vi.fn((_id: string, _at: number) => Promise.resolve())
    const host = document.body.appendChild(
      Object.assign(document.createElement("div"), { style: "width:800px;height:900px" })
    )
    const root = createRoot(host)
    await act(async () =>
      root.render(
        <PostCalendar {...CALENDAR} onMove={onMove} />
      )
    )

    const block = host.querySelector<HTMLElement>("[data-post-id=post]")!
    const hourHeight = host.querySelector("[data-day]")!.getBoundingClientRect().height / 4
    const { left, top } = block.getBoundingClientRect()
    const pointer = { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: "mouse" }
    await act(async () => {
      block.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, clientX: left + 10, clientY: top + 5 }))
      // 1.6 hours down: the 96 minutes snap to the nearest quarter hour, 90
      const y = top + 5 + hourHeight * 1.6
      window.dispatchEvent(new PointerEvent("pointermove", { ...pointer, clientX: left + 10, clientY: y }))
      window.dispatchEvent(new PointerEvent("pointerup", { ...pointer, clientX: left + 10, clientY: y }))
    })

    assert.deepStrictEqual(onMove.mock.calls, [["post", new Date(2026, 11, 10, 10, 30).getTime()]])
    await act(async () => root.unmount())
    host.remove()
  })

  it("a refused move shows the new time until the refusal, then rolls back", async () => {
    let refuse: (error: Error) => void = () => undefined
    const onMove = vi.fn(() => new Promise<void>((_, reject) => (refuse = reject)))
    const host = document.body.appendChild(
      Object.assign(document.createElement("div"), { style: "width:800px;height:900px" })
    )
    const root = createRoot(host)
    await act(async () =>
      root.render(
        <PostCalendar {...CALENDAR} onMove={onMove} />
      )
    )

    const block = host.querySelector<HTMLElement>("[data-post-id=post]")!
    const hourHeight = host.querySelector("[data-day]")!.getBoundingClientRect().height / 4
    const { left, top } = block.getBoundingClientRect()
    const pointer = { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: "mouse" }
    await act(async () => {
      block.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, clientX: left + 10, clientY: top + 5 }))
      const y = top + 5 + hourHeight
      window.dispatchEvent(new PointerEvent("pointermove", { ...pointer, clientX: left + 10, clientY: y }))
      window.dispatchEvent(new PointerEvent("pointerup", { ...pointer, clientX: left + 10, clientY: y }))
    })
    const label = () => host.querySelector("[data-post-id=post]")!.getAttribute("aria-label")!
    const moved = label()

    await act(async () => refuse(new Error("Refused")))

    assert.deepStrictEqual([moved.split(", ")[1], label().split(", ")[1]], ["10:00", "09:00"])
    await act(async () => root.unmount())
    host.remove()
  })

  it("a draft placed from the keyboard is scheduled at the slot the arrows picked", async () => {
    const onSchedule = vi.fn((_id: string, _at: number) => Promise.resolve())
    const host = document.body.appendChild(
      Object.assign(document.createElement("div"), { style: "width:800px;height:900px" })
    )
    const root = createRoot(host)
    await act(async () =>
      root.render(
        <PostCalendar
          {...CALENDAR}
          posts={NO_POSTS}
          drafts={DRAFTS}
          date={LATER}
          onMove={settle}
          onSchedule={onSchedule}
        />
      )
    )

    await act(async () => host.querySelector<HTMLElement>("[aria-controls]")!.click())
    host.querySelector<HTMLElement>("[data-draft-id=draft]")!.focus()
    await act(async () => userEvent.keyboard("{Enter}"))
    await act(async () => userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}"))
    await act(async () => userEvent.keyboard("{Enter}"))

    assert.deepStrictEqual(onSchedule.mock.calls, [["draft", new Date(2030, 0, 8, 9, 30).getTime()]])
    await act(async () => root.unmount())
    host.remove()
  })

  it("a draft dragged from the opened panel onto 10:00 is scheduled there", async () => {
    const onSchedule = vi.fn((_id: string, _at: number) => Promise.resolve())
    const host = document.body.appendChild(
      Object.assign(document.createElement("div"), { style: "width:800px;height:900px" })
    )
    const root = createRoot(host)
    await act(async () =>
      root.render(
        <PostCalendar
          {...CALENDAR}
          posts={NO_POSTS}
          drafts={DRAFTS}
          date={LATER}
          onMove={settle}
          onSchedule={onSchedule}
        />
      )
    )

    await act(async () => host.querySelector<HTMLElement>("[aria-controls]")!.click())
    const draft = host.querySelector<HTMLElement>("[data-draft-id=draft]")!
    const column = host.querySelector("[data-day]")!.getBoundingClientRect()
    const hourHeight = column.height / 4
    const from = draft.getBoundingClientRect()
    const pointer = { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: "mouse" }
    // A draft hangs 10px under the pointer: two hours below the grid's top, and that grip, is 10:00
    const x = column.left + column.width / 4
    const y = column.top + 2 * hourHeight + 12
    await act(async () => {
      draft.dispatchEvent(
        new PointerEvent("pointerdown", { ...pointer, clientX: from.left + 10, clientY: from.top + 10 })
      )
      window.dispatchEvent(new PointerEvent("pointermove", { ...pointer, clientX: x, clientY: y }))
      window.dispatchEvent(new PointerEvent("pointerup", { ...pointer, clientX: x, clientY: y }))
    })

    assert.deepStrictEqual(onSchedule.mock.calls, [["draft", new Date(2030, 0, 8, 10).getTime()]])
    await act(async () => root.unmount())
    host.remove()
  })

  it("Escape leaves a draft being placed in the tray", async () => {
    const onSchedule = vi.fn((_id: string, _at: number) => Promise.resolve())
    const host = document.body.appendChild(
      Object.assign(document.createElement("div"), { style: "width:800px;height:900px" })
    )
    const root = createRoot(host)
    await act(async () =>
      root.render(
        <PostCalendar
          {...CALENDAR}
          posts={NO_POSTS}
          drafts={DRAFTS}
          date={LATER}
          onMove={settle}
          onSchedule={onSchedule}
        />
      )
    )

    await act(async () => host.querySelector<HTMLElement>("[aria-controls]")!.click())
    host.querySelector<HTMLElement>("[data-draft-id=draft]")!.focus()
    await act(async () => userEvent.keyboard("{Enter}{ArrowDown}{Escape}{Enter}"))

    assert.deepStrictEqual(onSchedule.mock.calls, [])
    await act(async () => root.unmount())
    host.remove()
  })
})
