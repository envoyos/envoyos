/**
 * The stored light, dark or system preference and the class it applies to the document. It imports no components, so an
 * entry chunk can apply the theme before the first paint without loading any control. An app that builds on the kit
 * calls `createThemeStore` with its own storage keys; the platform apps use the exports below.
 * @stability unstable
 * @since 0.0.1
 */
import { useSyncExternalStore } from "react"

/**
 * What the owner chose: a fixed theme, or follow the system.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export type ThemePreference = "light" | "dark" | "system"

/**
 * Where one theme store keeps its choice.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export interface ThemeStoreOptions {
  /** The local storage key of the preference, such as `workspace-theme`. */
  readonly storageKey: string
  /** The local storage key of the accent the boot script copies to `data-accent`. Without it, the accent is left alone. */
  readonly accentKey?: string
}

/**
 * The preference, the theme showing and a setter, as one component reads them.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export interface ThemeState {
  readonly preference: ThemePreference
  readonly resolved: "light" | "dark"
  readonly setPreference: (preference: ThemePreference) => void
}

/**
 * One document's theme: a single source every subscriber shares. `themeBootScript` in `@envoyos/ui/theme-boot` paints
 * the same choice before the first frame.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export interface ThemeStore {
  /** The stored preference, the theme actually showing, and a setter that persists and applies it. */
  readonly useTheme: () => ThemeState
  /**
   * Persist and apply a choice. While a binding owns the preference, the choice applies at once and goes to the
   * binding's `save`. If `save` throws, the theme reverts and the error propagates.
   */
  readonly setPreference: (next: ThemePreference) => void
  /**
   * Let a stored setting own the preference, such as the account's theme. Until the returned function runs, the theme
   * reads `value` and choices call `save` instead of writing local storage. The value is also cached in local storage,
   * so the next boot paints it before the account loads.
   */
  readonly bindTheme: (value: string, save: (value: string) => void) => () => void
  /**
   * Apply the theme before mounting controls so their first transition starts on the correct surface. With
   * `"account"`, choices made before a binding arrives are ignored.
   */
  readonly initializeTheme: (source?: "account" | "local") => void
  /** Calls `listener` once per change of preference, system theme or another tab's storage. Returns the unsubscribe. */
  readonly subscribe: (listener: () => void) => () => void
}

/**
 * The media query the store and the boot script read to follow the system.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const DARK_QUERY = "(prefers-color-scheme: dark)"

const isPreference = (value: unknown): value is ThemePreference =>
  value === "light" || value === "dark" || value === "system"

/**
 * Create one theme store. Call it once per document at module scope: every `useTheme` reads the same source, and the
 * media and storage listeners exist only while at least one subscriber does.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const createThemeStore = ({ storageKey }: ThemeStoreOptions): ThemeStore => {
  const listeners = new Set<() => void>()

  let accountTheme = false
  let pagePreference: ThemePreference | undefined
  let optimistic: ThemePreference | undefined
  let binding: { readonly value: ThemePreference; readonly save: (value: string) => void } | undefined
  let detach: (() => void) | undefined

  const readStored = (): ThemePreference | undefined => {
    try {
      const stored = localStorage.getItem(storageKey)
      return isPreference(stored) ? stored : undefined
    } catch {
      // Storage can be blocked in private windows and sandboxed previews.
      return undefined
    }
  }

  const readPreference = (): ThemePreference => {
    if (optimistic) return optimistic
    if (binding) return binding.value
    if (pagePreference) return pagePreference

    const configured = document.documentElement.dataset.defaultTheme
    return readStored() ?? (configured === "dark" || configured === "light" ? configured : "system")
  }

  const prefersDark = () => typeof matchMedia === "function" && matchMedia(DARK_QUERY).matches

  const resolve = (preference: ThemePreference) =>
    preference === "dark" || (preference === "system" && prefersDark()) ? "dark" : "light"

  const applyTheme = (preference: ThemePreference) => {
    const dark = resolve(preference) === "dark"
    const root = document.documentElement
    if (root.classList.contains("dark") === dark) return

    // Surface and foreground transitions otherwise cross at different speeds.
    root.classList.add("switching-theme")
    root.classList.toggle("dark", dark)
    root.style.colorScheme = dark ? "dark" : "light"
    void getComputedStyle(root).colorScheme
    root.classList.remove("switching-theme")
  }

  const notify = () => {
    applyTheme(readPreference())
    for (const listener of listeners) listener()
  }

  const subscribe = (listener: () => void) => {
    applyTheme(readPreference())
    listeners.add(listener)

    if (!detach) {
      const media = matchMedia(DARK_QUERY)
      // The OS switching themes matters only while following the system.
      media.addEventListener("change", notify)
      window.addEventListener("storage", notify)
      detach = () => {
        media.removeEventListener("change", notify)
        window.removeEventListener("storage", notify)
      }
    }

    return () => {
      listeners.delete(listener)
      if (listeners.size > 0) return

      detach?.()
      detach = undefined
    }
  }

  const bindTheme = (value: string, save: (value: string) => void) => {
    const bound = isPreference(value) ? value : "system"
    binding = { value: bound, save }
    optimistic = undefined

    try {
      localStorage.setItem(storageKey, bound)
    } catch {
      // Without storage the next boot falls back to the installation default.
    }

    notify()
    return () => {
      binding = undefined
    }
  }

  const setPreference = (next: ThemePreference) => {
    if (binding) {
      optimistic = next
      notify()

      try {
        binding.save(next)
      } catch (error) {
        optimistic = undefined
        notify()
        throw error
      }
      return
    }
    if (accountTheme) return

    try {
      localStorage.setItem(storageKey, next)
      pagePreference = undefined
    } catch {
      pagePreference = next
    }
    notify()
  }

  const snapshot = () => {
    const preference = readPreference()
    return `${preference}:${resolve(preference)}`
  }

  const useTheme = (): ThemeState => {
    const current = useSyncExternalStore(subscribe, snapshot, () => "system:light")
    const [preference, resolved] = current.split(":") as [ThemePreference, "light" | "dark"]
    return { preference, resolved, setPreference }
  }

  const initializeTheme = (source: "account" | "local" = "local") => {
    accountTheme = source === "account"
    applyTheme(readPreference())
  }

  return { useTheme, setPreference, bindTheme, initializeTheme, subscribe }
}

/**
 * The storage keys the platform apps share.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const workspaceTheme: ThemeStoreOptions = { storageKey: "workspace-theme", accentKey: "workspace-accent" }

const platform = createThemeStore(workspaceTheme)

/**
 * The platform apps' theme store, keyed `workspace-theme`.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const themeStore: ThemeStore = platform

/**
 * The platform store's `useTheme`.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const useTheme = platform.useTheme

/**
 * The platform store's `bindTheme`.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const bindTheme = platform.bindTheme

/**
 * The platform store's `initializeTheme`.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const initializeTheme = platform.initializeTheme
