/**
 * Keyboard shortcuts for the kit and its apps: one `keydown` listener per shortcut, with `Mod` for Command on
 * Apple platforms and Control elsewhere.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useEffectEvent } from "react"

/**
 * Options for `useShortcut`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ShortcutOptions = {
  /** Defaults to `true`. */
  readonly enabled?: boolean | undefined
  /**
   * Leave the key to a focused text field, select or rich-text editor. Defaults to `true` for keys that type, and
   * to `false` for `Mod` shortcuts and Escape, which type nothing.
   */
  readonly ignoreInputs?: boolean | undefined
  /** Skip a key another listener already handled with `preventDefault()`. Defaults to `false`. */
  readonly ignoreDefaultPrevented?: boolean | undefined
}

/**
 * The parts of a key press a shortcut reads, so the rule can be checked without a DOM.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ShortcutEvent =
  Pick<
    KeyboardEvent,
    "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "isComposing" | "defaultPrevented"
  > &
  {
    readonly target: unknown
  }

type Platform = "apple" | "other"

const UNTYPED = /^(?:Escape|F\d{1,2})$/

function editable(target: unknown): boolean {
  if (typeof target !== "object" || target === null) return false
  const element = target as { readonly tagName?: string; readonly type?: string; readonly isContentEditable?: boolean }
  if (element.isContentEditable) return true
  if (element.tagName === "TEXTAREA" || element.tagName === "SELECT") return true
  if (element.tagName !== "INPUT") return false

  return !["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"].includes(
    element.type ?? "text"
  )
}

function sameKey(wanted: string, event: ShortcutEvent): boolean {
  if (event.key.toLowerCase() === wanted.toLowerCase()) return true

  // Option on a Mac turns letters into symbols, so fall back to the physical key for letters and digits.
  return /^[a-z0-9]$/i.test(wanted) && (event.code === "Key" + wanted.toUpperCase() || event.code === "Digit" + wanted)
}

/**
 * Whether `shortcut`, like `"Mod+Shift+U"`, `"/"` or `"Escape"`, fires for this key press. A press that ends an IME
 * composition never fires one. Shift is ignored for symbols, whose character already says whether it was held.
 * @stability unstable
 * @category utilities
 * @since 0.0.1
 */
export function shortcutFires(
  shortcut: string,
  event: ShortcutEvent,
  options: ShortcutOptions,
  platform: Platform
): boolean {
  if (options.enabled === false || event.isComposing) return false
  if (options.ignoreDefaultPrevented && event.defaultPrevented) return false

  // The last part is the key, so `Mod++` would name the plus key.
  const parts = shortcut.split("+")
  const key = parts.pop() || "+"
  const modifiers = new Set(parts)
  const mod = modifiers.has("Mod")
  const command = modifiers.has("Meta") || (mod && platform === "apple")
  const control = modifiers.has("Control") || (mod && platform === "other")
  const symbol = key.length === 1 && !/[a-z0-9]/i.test(key)

  if (event.metaKey !== command || event.ctrlKey !== control || event.altKey !== modifiers.has("Alt")) return false
  if (!symbol && event.shiftKey !== modifiers.has("Shift")) return false
  if (!sameKey(key, event)) return false

  const typed = !command && !control && !UNTYPED.test(key)

  return !((options.ignoreInputs ?? typed) && editable(event.target))
}

const platform = (): Platform =>
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? "apple" : "other"

/**
 * Runs `handler` when `shortcut` is pressed anywhere in the document, and prevents the browser's own action for
 * it. Pass `undefined` to register nothing, so several components can share a page.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useShortcut(
  shortcut: string | undefined,
  handler: (event: KeyboardEvent) => void,
  options: ShortcutOptions = {}
): void {
  const run = useEffectEvent(handler)
  const { enabled, ignoreInputs, ignoreDefaultPrevented } = options

  useEffect(() => {
    if (shortcut === undefined || enabled === false) return undefined
    const current = platform()
    const listener = (event: KeyboardEvent) => {
      if (!shortcutFires(shortcut, event, { ignoreInputs, ignoreDefaultPrevented }, current)) return
      event.preventDefault()
      run(event)
    }
    document.addEventListener("keydown", listener)

    return () => document.removeEventListener("keydown", listener)
  }, [enabled, ignoreDefaultPrevented, ignoreInputs, shortcut])
}
