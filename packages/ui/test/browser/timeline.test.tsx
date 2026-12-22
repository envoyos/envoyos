import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { Timeline, TimelineItem, TimelineTitle } from "../../src/timeline.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("Timeline", () => {
  it("starts the twentieth item as soon as the ninth", async () => {
    const host = document.createElement("div")
    await act(async () =>
      mount(host).render(
        <Timeline>
          {Array.from({ length: 20 }, (_, index) => (
            <TimelineItem key={index}>
              <TimelineTitle>Event {index + 1}</TimelineTitle>
            </TimelineItem>
          ))}
        </Timeline>
      )
    )
    const items = host.querySelectorAll("[data-slot=timeline-item]")
    assert.strictEqual(items.length, 20)
    assert.strictEqual(getComputedStyle(items[19]!).animationDelay, "0.48s")
  })
})
