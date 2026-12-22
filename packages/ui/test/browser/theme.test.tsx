import { afterEach, assert, describe, it } from "@effect/vitest"

import { createThemeStore } from "../../src/theme-preference.ts"

const storageKey = "theme-test"

afterEach(() => {
  localStorage.removeItem(storageKey)
  document.documentElement.classList.remove("dark")
})

describe("createThemeStore", () => {
  it("keeps notifying the other subscribers after one leaves", () => {
    const store = createThemeStore({ storageKey })
    const calls = [0, 0, 0]
    const [leave] = calls.map((_, index) =>
      store.subscribe(() => {
        calls[index]! += 1
      })
    )

    leave!()
    window.dispatchEvent(new StorageEvent("storage", { key: storageKey }))

    assert.deepStrictEqual(calls, [0, 1, 1])
  })

  it("reverts the theme when the bound save fails", () => {
    const store = createThemeStore({ storageKey })
    store.bindTheme("light", () => {
      throw new Error("offline")
    })

    assert.throws(() => store.setPreference("dark"), "offline")
    assert.isFalse(document.documentElement.classList.contains("dark"))
  })
})
