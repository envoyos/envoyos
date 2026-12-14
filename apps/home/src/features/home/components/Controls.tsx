/**
 * Desktop appearance controls. The native inputs retain keyboard and label behavior.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { useId } from "react"

import { useTheme } from "../../../lib/theme.ts"

/** @internal */
export function Switch(
  { checked, onCheckedChange, "aria-label": label }: {
    checked: boolean
    onCheckedChange: (next: boolean) => void
    "aria-label"?: string
  }
) {
  return (
    <input
      role="switch"
      type="checkbox"
      className="glass-switch"
      aria-label={label}
      checked={checked}
      onChange={(event) => onCheckedChange(event.currentTarget.checked)}
    />
  )
}

/** @internal */
export function ThemeSwitch({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme()
  const group = useId()

  return (
    <Glass
      role="radiogroup"
      aria-label="Theme"
      radius={16}
      bevel={4}
      tint="var(--control-well)"
      fallback="var(--color-popover)"
      className={"glass-options " + (className ?? "")}
    >
      {(["light", "dark", "system"] as const).map((theme) => {
        const name = theme[0].toUpperCase() + theme.slice(1)

        return (
          <label key={theme} title={name}>
            <input
              type="radio"
              name={group}
              value={theme}
              aria-label={name}
              checked={preference === theme}
              onChange={() => setPreference(theme)}
              className="sr-only"
            />
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 20 20"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            >
              {theme === "light" ?
                (
                  <>
                    <circle cx="10" cy="10" r="4" />
                    <path d="M10 1v2m0 14v2M1 10h2m14 0h2M3.6 3.6 5 5m10 10 1.4 1.4M3.6 16.4 5 15M15 5l1.4-1.4" />
                  </>
                ) :
                theme === "dark" ?
                <path d="M17.8 12A8 8 0 0 1 8 2.2 8 8 0 1 0 17.8 12Z" /> :
                (
                  <>
                    <rect x="1.5" y="3" width="17" height="11.6" rx="2" />
                    <path d="M10 15v2.5m-3 0h6" />
                  </>
                )}
            </svg>
          </label>
        )
      })}
    </Glass>
  )
}
