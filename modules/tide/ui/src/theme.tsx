import { useCallback, useSyncExternalStore } from "react"

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react"

import { cn } from "./lib/cn.ts"
import { SegmentedControl, SegmentedControlItem } from "./segmented-control.tsx"

export type ThemePreference = "light" | "dark" | "system"

const STORAGE_KEY = "tide-theme"
const DARK_QUERY = "(prefers-color-scheme: dark)"

const listeners = new Set<() => void>()

let accountTheme = false
let binding: { value: ThemePreference; change: (value: string) => void } | undefined

/** @stability unstable */
export function bindTheme(value: string, change: (value: string) => void) {
  binding = { value: value === "dark" || value === "light" ? value : "system", change }
  notify()
  return () => {
    binding = undefined
  }
}

function readPreference(): ThemePreference {
  if (binding) return binding.value
  const configured = document.documentElement.dataset.defaultTheme
  const fallback = configured === "dark" || configured === "light" ? configured : "system"
  if (accountTheme) return fallback
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored === "light" || stored === "dark" || stored === "system" ? stored : fallback
  } catch {
    // Storage can be blocked in private windows and sandboxed previews.
    return fallback
  }
}

function prefersDark(): boolean {
  return typeof matchMedia === "function" && matchMedia(DARK_QUERY).matches
}

function applyTheme(preference: ThemePreference): void {
  const dark = preference === "dark" || (preference === "system" && prefersDark())
  const root = document.documentElement
  root.classList.toggle("dark", dark)
  root.style.colorScheme = dark ? "dark" : "light"
}

function notify(): void {
  applyTheme(readPreference())
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const media = matchMedia(DARK_QUERY)
  // The OS switching themes matters only while following the system.
  media.addEventListener("change", notify)
  window.addEventListener("storage", notify)
  return () => {
    listeners.delete(listener)
    media.removeEventListener("change", notify)
    window.removeEventListener("storage", notify)
  }
}

function resolvedSnapshot(): string {
  const preference = readPreference()
  const dark = preference === "dark" || (preference === "system" && prefersDark())
  return `${preference}:${dark ? "dark" : "light"}`
}

/** The stored preference, the theme actually showing, and a setter that persists and applies it. */
export function useTheme(): {
  readonly preference: ThemePreference
  readonly resolved: "light" | "dark"
  readonly setPreference: (preference: ThemePreference) => void
} {
  const snapshot = useSyncExternalStore(subscribe, resolvedSnapshot, () => "system:light")
  const [preference, resolved] = snapshot.split(":") as [ThemePreference, "light" | "dark"]
  const setPreference = useCallback((next: ThemePreference) => {
    if (binding) {
      binding.change(next)
      return
    }
    if (accountTheme) return
    try {
      if (next === "system") localStorage.removeItem(STORAGE_KEY)
      else localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Without storage the choice lasts for this page only.
    }
    applyTheme(next)
    for (const listener of listeners) listener()
  }, [])
  return { preference, resolved, setPreference }
}

const OPTIONS = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
  { value: "system", label: "System", Icon: MonitorIcon }
] as const

/** Light, dark or follow the system, as a segmented control. */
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
      className={cn(className)}
    >
      {OPTIONS.map(({ value, label, Icon }) => (
        <SegmentedControlItem key={value} value={value} aria-label={label}>
          <Icon aria-hidden="true" />
          {labels ? label : null}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

export function initializeTheme(source: "account" | "local" = "local") {
  accountTheme = source === "account"
  applyTheme(readPreference())
  if (accountTheme) return
  try {
    document.documentElement.dataset.accent = localStorage.getItem("tide-accent") || "blue"
  } catch {
    document.documentElement.dataset.accent = "blue"
  }
}
