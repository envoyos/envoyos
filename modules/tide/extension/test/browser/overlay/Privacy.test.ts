import { afterEach, assert, beforeEach, describe, it, vi } from "@effect/vitest"
import { mount } from "../../../src/overlay/Mount.tsx"
import { postIdOf } from "../../../src/shared/PostDom.ts"
import { DEFAULT_SETTINGS } from "../../../src/shared/Settings.ts"
import home from "../../fixtures/x/home.html?raw"

const page = document.createElement("div")
const path = location.href
let stop: (() => void) | undefined
beforeEach(() => {
  page.innerHTML = home
  document.body.append(page)
})
afterEach(() => {
  stop?.()
  page.remove()
  history.replaceState(null, "", path)
})

describe("tide in X", () => {
  it.each(["/messages/17", "/settings/account", "/i/chat", "/login", "/i/payments"])("leaves %s alone", (route) => {
    history.replaceState(null, "", route)
    const before = page.innerHTML
    stop = mount(DEFAULT_SETTINGS.overlay)
    assert.strictEqual(page.innerHTML, before)
  })

  it("shows Ask before lookup on reposts without a timestamp element", async () => {
    history.replaceState(null, "", "/home")
    const article = page.querySelector("article")!
    article.querySelector("time")!.remove()
    article.querySelector("[data-testid='reply']")!.remove()
    article.insertAdjacentHTML("afterbegin", "<div role=\"link\"><a href=\"/other/status/12\">Quote</a></div>")
    assert.strictEqual(postIdOf(article), "42")

    stop = mount(DEFAULT_SETTINGS.overlay)
    await vi.waitFor(() => assert.isNotNull(article.querySelector("[role='group'] > span")))
  })

  it("places Ask before a clipped action row on a post and follows replacements", async () => {
    history.replaceState(null, "", "/sam/status/42")
    const group = page.querySelector<HTMLElement>("[role=group]")!
    group.style.overflow = "hidden"
    stop = mount(DEFAULT_SETTINGS.overlay)
    assert.equal(group.previousElementSibling?.tagName, "SPAN")
    const replacement = group.cloneNode(true) as HTMLElement
    group.replaceWith(replacement)
    await vi.waitFor(() => {
      assert.equal(replacement.previousElementSibling?.tagName, "SPAN")
      assert.lengthOf(page.querySelectorAll("article > span"), 1)
    })
  })

  it("offers Ask on post detail without a timestamp or action group", () => {
    history.replaceState(null, "", "/sam/status/42")
    page.querySelector("article")!.remove()
    const before = document.body.childElementCount
    stop = mount(DEFAULT_SETTINGS.overlay)
    assert.strictEqual(document.body.childElementCount, before + 1)

    history.replaceState(null, "", "/messages")
    window.dispatchEvent(new PopStateEvent("popstate"))
    assert.strictEqual(document.body.childElementCount, before)
  })

  it("skips the messages drawer and removes Check on private navigation", () => {
    history.replaceState(null, "", "/home")
    const drawer = page.querySelector("[data-testid='DMDrawer']")!
    const before = drawer.innerHTML
    const composer = page.querySelector("#composer")!
    stop = mount(DEFAULT_SETTINGS.overlay)

    assert.strictEqual(composer.childElementCount, 3)
    assert.strictEqual(drawer.innerHTML, before)
    history.replaceState(null, "", "/messages")
    window.dispatchEvent(new PopStateEvent("popstate"))
    assert.strictEqual(composer.childElementCount, 2)
  })
})
