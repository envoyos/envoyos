import { assert, describe, it } from "@effect/vitest"

import { shortcutFires } from "../src/lib/shortcut.ts"

const press = (key: string, extra: Partial<Parameters<typeof shortcutFires>[1]> = {}) => ({
  key,
  code: "",
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  defaultPrevented: false,
  target: null,
  ...extra
})

const field = { tagName: "INPUT", type: "text", isContentEditable: false }

describe("shortcutFires", () => {
  it("matches Mod to Command on Apple platforms and Control elsewhere", () => {
    assert.deepStrictEqual(
      [
        shortcutFires("Mod+K", press("k", { metaKey: true }), {}, "apple"),
        shortcutFires("Mod+K", press("k", { ctrlKey: true }), {}, "apple"),
        shortcutFires("Mod+K", press("k", { ctrlKey: true }), {}, "other"),
        shortcutFires("Mod+Shift+U", press("U", { metaKey: true, shiftKey: true }), {}, "apple"),
        shortcutFires("Mod+Shift+U", press("u", { metaKey: true }), {}, "apple")
      ],
      [true, false, true, true, false]
    )
  })

  it("ignores a key that finishes an IME composition", () => {
    assert.isFalse(shortcutFires("Mod+K", press("k", { metaKey: true, isComposing: true }), {}, "apple"))
  })

  it("leaves plain keys to editable targets and lets Mod shortcuts through", () => {
    const editor = { tagName: "DIV", isContentEditable: true }

    assert.deepStrictEqual(
      [
        shortcutFires("J", press("j", { target: field }), {}, "apple"),
        shortcutFires("/", press("/", { target: editor }), {}, "apple"),
        shortcutFires(
          "J",
          press("j", { target: { tagName: "INPUT", type: "checkbox", isContentEditable: false } }),
          {},
          "apple"
        ),
        shortcutFires("Mod+K", press("k", { metaKey: true, target: field }), {}, "apple"),
        shortcutFires("Mod+B", press("b", { metaKey: true, target: field }), { ignoreInputs: true }, "apple"),
        shortcutFires("Escape", press("Escape", { target: field }), { ignoreInputs: false }, "apple")
      ],
      [false, false, true, true, false, true]
    )
  })

  it("skips a disabled shortcut and, when asked, a key another listener handled", () => {
    assert.deepStrictEqual(
      [
        shortcutFires("J", press("j"), { enabled: false }, "apple"),
        shortcutFires("Escape", press("Escape", { defaultPrevented: true }), { ignoreDefaultPrevented: true }, "apple"),
        shortcutFires("Escape", press("Escape", { defaultPrevented: true }), {}, "apple")
      ],
      [false, false, true]
    )
  })
})
