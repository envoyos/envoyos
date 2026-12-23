import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import {
  Sidebar,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSearch,
  SidebarTrigger
} from "../../src/sidebar.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const render = async () => {
  // Below the md breakpoint the sidebar is a closed sheet; these tests are about the desktop panel.
  await page.viewport(1280, 800)
  const host = document.createElement("div")
  await act(async () =>
    mount(host).render(
      <SidebarProvider>
        <Sidebar label="Workspace">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton isActive>
                <span>Inbox</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton render={<a href="#drafts" />}>
                <span>Drafts</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </Sidebar>
        <div contentEditable suppressContentEditableWarning aria-label="Notes" role="textbox">
          Draft
        </div>
      </SidebarProvider>
    )
  )
  const state = () => host.querySelector("[data-slot=sidebar-root]")?.getAttribute("data-state")

  return { host, state }
}

describe("Sidebar", () => {
  it("is a navigation landmark named by its label", async () => {
    await render()

    assert.isNotNull(page.getByRole("navigation", { name: "Workspace" }).query())
  })

  it("marks the active item as the current page", async () => {
    await render()

    const inbox = page.getByRole("button", { name: "Inbox" }).element()
    const drafts = page.getByRole("link", { name: "Drafts" }).element()

    assert.deepStrictEqual([inbox.getAttribute("aria-current"), drafts.getAttribute("aria-current")], ["page", null])
  })

  it("leaves Mod+B to a rich-text editor", async () => {
    const { state } = await render()
    const editor = page.getByRole("textbox", { name: "Notes" }).element() as HTMLElement

    await act(async () => editor.focus())
    await userEvent.keyboard("{ControlOrMeta>}b{/ControlOrMeta}")
    const inEditor = state()
    await act(async () => editor.blur())
    await userEvent.keyboard("{ControlOrMeta>}b{/ControlOrMeta}")

    assert.deepStrictEqual([inEditor, state()], ["expanded", "collapsed"])
  })

  it("names Mod+B on the trigger only while the shortcut is on", async () => {
    await page.viewport(1280, 800)
    await act(async () =>
      mount(document.createElement("div")).render(
        <>
          <SidebarProvider>
            <SidebarTrigger aria-label="With shortcut" />
          </SidebarProvider>
          <SidebarProvider shortcut={false}>
            <SidebarTrigger aria-label="Without shortcut" />
          </SidebarProvider>
        </>
      )
    )

    const keys = (name: string) => page.getByRole("button", { name }).element().getAttribute("aria-keyshortcuts")

    assert.deepStrictEqual([keys("With shortcut") !== null, keys("Without shortcut")], [true, null])
  })

  describe("off canvas", () => {
    const renderOffCanvas = async (defaultOpen: boolean) => {
      await page.viewport(1280, 800)
      const host = document.createElement("div")
      await act(async () =>
        mount(host).render(
          <SidebarProvider defaultOpen={defaultOpen} shortcut={false}>
            <Sidebar collapsible="offcanvas" label="Workspace">
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton>
                    <span>Inbox</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </Sidebar>
          </SidebarProvider>
        )
      )
      const nav = host.querySelector<HTMLElement>("[data-slot=sidebar]")!
      const edge = host.querySelector<HTMLElement>("[data-slot=sidebar-edge]")!
      const root = host.querySelector<HTMLElement>("[data-slot=sidebar-root]")!

      return { nav, edge, root }
    }

    // Playwright's real mouse, so the edge can capture the pointer. Drop positions are relative to the page.
    const drag = (edge: HTMLElement, x: number) =>
      userEvent.dragAndDrop(edge, document.documentElement, { targetPosition: { x, y: 200 } })

    it("hides the whole panel when collapsed", async () => {
      const { nav, root } = await renderOffCanvas(false)

      assert.deepStrictEqual(
        [getComputedStyle(nav).visibility, root.firstElementChild!.getBoundingClientRect().width],
        ["hidden", 0]
      )
    })

    it("settles a dragged edge open or closed at the halfway point", async () => {
      const { edge, root } = await renderOffCanvas(true)

      await drag(edge, 100)
      const afterClose = root.getAttribute("data-state")
      await drag(edge, 200)

      assert.deepStrictEqual([afterClose, root.getAttribute("data-state")], ["collapsed", "expanded"])
    })
  })

  describe("search in the rail", () => {
    const renderRail = async () => {
      await page.viewport(1280, 800)
      const host = document.createElement("div")
      await act(async () =>
        mount(host).render(
          <SidebarProvider defaultOpen={false}>
            <Sidebar label="Workspace">
              <SidebarSearch />
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton>
                    <span>Inbox</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </Sidebar>
          </SidebarProvider>
        )
      )

      return () => host.querySelector("[data-slot=sidebar-root]")?.getAttribute("data-state")
    }

    it("collapses again when focus passes the search without typing", async () => {
      const state = await renderRail()

      await userEvent.click(page.getByRole("searchbox", { name: "Search" }).element())
      const opened = state()
      await userEvent.tab()

      assert.deepStrictEqual([opened, state()], ["expanded", "collapsed"])
    })

    it("stays open once something is typed", async () => {
      const state = await renderRail()

      await userEvent.click(page.getByRole("searchbox", { name: "Search" }).element())
      await userEvent.keyboard("in")
      await userEvent.tab()

      assert.strictEqual(state(), "expanded")
    })
  })
})
