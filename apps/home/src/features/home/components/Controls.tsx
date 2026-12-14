/**
 * Choose a theme for Home and the account screens.
 * @stability unstable
 * @since 0.0.1
 */
import { SegmentedControl } from "@envoyos/glass-ui"

import { useTheme } from "../../../lib/theme.ts"

/** @internal */
export function ThemeSwitch({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme()

  return (
    <SegmentedControl
      aria-label="Theme"
      className={className ? "min-w-max " + className : "min-w-max"}
      height={32}
      value={preference}
      onValueChange={(theme) => {
        if (theme === "light" || theme === "dark" || theme === "system") setPreference(theme)
      }}
      options={["light", "dark", "system"].map((theme) => ({
        value: theme,
        label: (
          <>
            <span className="sr-only">{theme[0].toUpperCase() + theme.slice(1)}</span>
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
          </>
        )
      }))}
    />
  )
}
