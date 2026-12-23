import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import { DonutChart } from "../../src/donut-chart.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const SEGMENTS = [
  { key: "replies", label: "Replies", value: 1 },
  { key: "posts", label: "Posts", value: 1 },
  { key: "quotes", label: "Quotes", value: 1 }
] as const

const render = async () => {
  const host = document.createElement("div")
  await act(async () => mount(host).render(<DonutChart label="Posts by kind" segments={SEGMENTS} />))
  const rows = [...host.querySelectorAll<HTMLButtonElement>("li button")]

  return { host, rows }
}

describe("DonutChart", () => {
  it("rounds legend shares so they add up to 100", async () => {
    const { rows } = await render()

    const percents = rows.map((row) => row.textContent?.match(/(\d+)%/)?.[1])

    assert.deepStrictEqual(percents, ["34", "33", "33"])
  })

  it("reports a legend row pressed only once it is pinned, not on hover", async () => {
    const { host, rows } = await render()
    const replies = rows[0]!

    await userEvent.hover(replies)
    const hovered = replies.getAttribute("aria-pressed")
    await userEvent.click(replies)
    await userEvent.unhover(replies)
    await act(async () => replies.blur())

    assert.deepStrictEqual([hovered, replies.getAttribute("aria-pressed")], ["false", "true"])
    // The pinned segment keeps the centre after the pointer and focus leave.
    assert.include(host.textContent, "Replies")
    assert.include(host.querySelector(".pointer-events-none")?.textContent ?? "", "Replies")
  })

  it("lists each segment for screen readers when the legend is off", async () => {
    const host = document.createElement("div")
    await act(async () => mount(host).render(<DonutChart label="Posts by kind" legend={false} segments={SEGMENTS} />))

    const items = page.getByRole("list", { name: "Posts by kind" }).getByRole("listitem").elements()

    assert.deepStrictEqual(items.map((item) => item.textContent), [
      "Replies, 1, 34%",
      "Posts, 1, 33%",
      "Quotes, 1, 33%"
    ])
  })
})
