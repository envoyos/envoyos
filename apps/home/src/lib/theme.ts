import { installation } from "@envoyos/react/Branding"
import { useSyncExternalStore } from "react"

type Preference = "light" | "dark" | "system"
let preference: Preference = "system"
let save: ((value: string) => void) | undefined
const listeners = new Set<() => void>()

function apply(value: string) {
  preference = value === "dark" || value === "light" ? value : "system"
  document.documentElement.dataset.theme = preference
  for (const listener of listeners) listener()
}

/** @internal */
export function initializeTheme() {
  let value = installation?.theme ?? "system"
  try {
    const stored = localStorage.getItem("home.theme")
    if (stored === "light" || stored === "dark" || stored === "system") value = stored
  } catch {
    // Storage is optional on the sign-in surface.
  }
  apply(value)
}

/** @internal */
export function bindTheme(value: string, change: (value: string) => void) {
  save = change
  apply(value)
  return () => {
    save = undefined
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** @internal */
export function useTheme() {
  return {
    preference: useSyncExternalStore(subscribe, () => preference),
    setPreference(value: Preference) {
      apply(value)
      save?.(value)
      try {
        localStorage.setItem("home.theme", value)
      } catch {
        // Keep the live choice even when a local copy cannot be saved.
      }
    }
  }
}
