/**
 * The stored light, dark or system preference and the class it applies to the document. It imports no components, so an
 * entry chunk can apply the theme before the first paint without loading any control.
 * @stability unstable
 * @since 0.0.1
 */
import { useCallback, useSyncExternalStore } from "react"

/**
 * What the owner chose: a fixed theme, or follow the system.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export type ThemePreference = "light" | "dark" | "system"

const STORAGE_KEY = "workspace-theme"
const DARK_QUERY = "(prefers-color-scheme: dark)"

/**
 * Inline this in `<head>` (before styles paint) so the stored theme applies on first paint instead of
 * flashing light. It mirrors `applyTheme`.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const THEME_BOOT_SCRIPT =
  `(()=>{try{document.documentElement.dataset.accent=localStorage.getItem("workspace-accent")||"blue";var p=localStorage.getItem("${STORAGE_KEY}")||"system";var d=p==="dark"||(p==="system"&&matchMedia("${DARK_QUERY}").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})()`

const listeners = new Set<() => void>()

let accountTheme = false
let pagePreference: ThemePreference | undefined
let binding: { value: ThemePreference; change: (value: string) => void } | undefined

/**
 * Let a stored setting own the preference, such as the account's theme. Until the returned function runs, the theme
 * reads `value` and choices call `change` instead of writing local storage.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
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
  if (pagePreference) return pagePreference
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
  if (root.classList.contains("dark") === dark) return

  // Surface and foreground transitions otherwise cross at different speeds.
  root.classList.add("switching-theme")
  root.classList.toggle("dark", dark)
  root.style.colorScheme = dark ? "dark" : "light"
  void getComputedStyle(root).colorScheme
  root.classList.remove("switching-theme")
}

/**
 * Read the saved theme before mounting controls so their first transition starts on the correct surface.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export function initializeTheme(source: "account" | "local" = "local") {
  accountTheme = source === "account"
  applyTheme(readPreference())
}

function notify(): void {
  applyTheme(readPreference())
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  applyTheme(readPreference())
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

/**
 * The stored preference, the theme actually showing, and a setter that persists and applies it.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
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
      localStorage.setItem(STORAGE_KEY, next)
      pagePreference = undefined
    } catch {
      pagePreference = next
    }
    notify()
  }, [])
  return { preference, resolved, setPreference }
}
