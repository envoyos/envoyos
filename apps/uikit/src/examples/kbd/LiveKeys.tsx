/**
 * Kbd example: key caps that show the keys the reader presses.
 * @stability unstable
 * @since 0.0.1
 */
import { type KeyboardEvent, useState } from "react"

import { Kbd, KbdGroup } from "@envoyos/ui/kbd"

const MODIFIERS = [
  ["Control", "Ctrl"],
  ["Alt", "Alt"],
  ["Shift", "Shift"],
  ["Meta", "Meta"]
] as const

const KEY_NAMES: Readonly<Record<string, string>> = {
  " ": "Space",
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→"
}

const isModifier = (key: string) => MODIFIERS.some(([modifier]) => modifier === key)

const keyName = (key: string) => KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key)

/**
 * Key caps that show the keys the reader presses.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LiveKeys() {
  const [keys, setKeys] = useState<ReadonlyArray<string>>([])

  const showKeys = (event: KeyboardEvent<HTMLButtonElement>) => {
    // Tab still moves focus, so the tester never traps the keyboard.
    if (event.key === "Tab") return

    event.preventDefault()

    const held = MODIFIERS
      .filter(([modifier]) => event.getModifierState(modifier))
      .map(([, label]) => label)

    setKeys(isModifier(event.key) ? held : [...held, keyName(event.key)])
  }

  return (
    <button
      type="button"
      aria-label="Press a key combination"
      onKeyDown={showKeys}
      className="flex h-28 w-full max-w-[360px] flex-col items-center justify-center gap-3 rounded-xl bg-bg-2 shadow-hairline outline-none focus-ring"
    >
      {keys.length === 0 ?
        <span className="text-sm text-fg-muted">Click here, then press any keys</span> :
        (
          <KbdGroup aria-live="polite">
            {keys.map((key) => (
              <Kbd key={key} size="lg">
                {key}
              </Kbd>
            ))}
          </KbdGroup>
        )}
    </button>
  )
}
