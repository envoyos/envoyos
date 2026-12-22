/**
 * Kbd example: a list of single-key shortcuts and key sequences.
 * @stability unstable
 * @since 0.0.1
 */
import { Kbd, KbdGroup } from "@envoyos/ui/kbd"

const SHORTCUTS = [
  { action: "Search", keys: ["/"] },
  { action: "New task", keys: ["C"] },
  { action: "Assign to me", keys: ["I"] },
  { action: "Go to inbox", keys: ["G", "I"] },
  { action: "Show shortcuts", keys: ["?"] },
  { action: "Close", keys: ["Esc"] }
] as const

/**
 * A list of single-key shortcuts and key sequences.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ShortcutList() {
  return (
    <ul className="w-full max-w-[360px] overflow-hidden rounded-xl bg-bg shadow-card">
      {SHORTCUTS.map((shortcut) => (
        <li
          key={shortcut.action}
          className="flex h-11 items-center justify-between gap-4 px-4 text-sm font-medium [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
        >
          {shortcut.action}
          <KbdGroup>
            {shortcut.keys.map((key, index) => (
              <span key={key} className="inline-flex items-center gap-1">
                {index > 0 ? <span className="text-[12px] font-normal text-fg-subtle">then</span> : null}
                <Kbd>{key}</Kbd>
              </span>
            ))}
          </KbdGroup>
        </li>
      ))}
    </ul>
  )
}
