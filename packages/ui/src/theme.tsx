/**
 * The theme preference API and its segmented control. Entry chunks import `./theme-preference.ts` directly so the
 * control and its icons stay out of them.
 * @stability unstable
 * @since 0.0.1
 */
import { useCallback } from "react"

import { MonitorIcon, MoonIcon, SunIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"
import { SegmentedControl, SegmentedControlItem } from "./segmented-control.tsx"
import { useTheme } from "./theme-preference.ts"

export {
  bindTheme,
  createThemeStore,
  initializeTheme,
  type ThemePreference,
  type ThemeState,
  type ThemeStore,
  themeStore,
  type ThemeStoreOptions,
  useTheme,
  workspaceTheme
} from "./theme-preference.ts"

const OPTIONS = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
  { value: "system", label: "System", Icon: MonitorIcon }
] as const

/**
 * Light, dark or follow the system, as a segmented control.
 * @stability unstable
 * @category theme
 * @since 0.0.1
 */
export function ThemeSwitch({ className, labels = false }: { readonly className?: string; readonly labels?: boolean }) {
  const { preference, setPreference } = useTheme()
  const change = useCallback(
    (value: unknown) => {
      if (value === "light" || value === "dark" || value === "system") setPreference(value)
    },
    [setPreference]
  )

  return (
    <SegmentedControl
      size="sm"
      block
      value={preference}
      onValueChange={change}
      aria-label="Theme"
      className={cn("min-w-0", className)}
    >
      {OPTIONS.map(({ value, label, Icon }) => (
        <SegmentedControlItem className={labels ? "px-1 text-xs" : "px-0"} key={value} value={value} aria-label={label}>
          <Icon aria-hidden="true" />
          {labels ? label : null}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
