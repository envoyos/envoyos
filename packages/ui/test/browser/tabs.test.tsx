import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import { Tabs, TabsList, TabsPanel, TabsPanels, TabsTab } from "../../src/tabs.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const render = async () => {
  const host = document.createElement("div")
  await act(async () =>
    mount(host).render(
      <Tabs defaultValue="long">
        <TabsList aria-label="Sections">
          <TabsTab value="long">Long</TabsTab>
          <TabsTab value="short">Short</TabsTab>
        </TabsList>
        <TabsPanels className="stack">
          <TabsPanel value="long">
            <div style={{ height: 200 }}>
              <button type="button">Long action</button>
            </div>
          </TabsPanel>
          <TabsPanel value="short">
            <div style={{ height: 40 }}>Short</div>
          </TabsPanel>
        </TabsPanels>
      </Tabs>
    )
  )

  return host.querySelector<HTMLElement>(".stack")!
}

describe("TabsPanels", () => {
  it("keeps the tallest panel's height when a shorter tab is chosen", async () => {
    const stack = await render()

    await userEvent.click(page.getByRole("tab", { name: "Short" }).element())

    assert.strictEqual(stack.getBoundingClientRect().height, 200)
  })

  it("keeps the panel not shown out of the accessibility tree", async () => {
    await render()

    await userEvent.click(page.getByRole("tab", { name: "Short" }).element())

    assert.isNull(page.getByRole("button", { name: "Long action" }).query())
  })
})
