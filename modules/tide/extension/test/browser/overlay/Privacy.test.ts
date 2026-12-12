import { afterEach, assert, beforeEach, describe, it } from "@effect/vitest"
import { mount } from "../../../src/overlay/Mount.tsx"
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
