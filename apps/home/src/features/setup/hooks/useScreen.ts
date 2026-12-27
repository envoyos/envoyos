/**
 * The setup screen in the address, so a reload and the browser's back button both land on it.
 * @stability unstable
 * @since 0.0.1
 */
import { useCallback, useSyncExternalStore } from "react"

import { type ScreenId, screenIn } from "../model/steps.ts"

const changed = "home:setup-screen"

const subscribe = (notify: () => void) => {
  window.addEventListener("popstate", notify)
  window.addEventListener(changed, notify)

  return () => {
    window.removeEventListener("popstate", notify)
    window.removeEventListener(changed, notify)
  }
}

/**
 * The screen the address names, and the way to another one. The page also runs in the preview, which has no router.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useScreen() {
  const screen = useSyncExternalStore(subscribe, () => screenIn(location.search))

  const open = useCallback((next: ScreenId) => {
    const url = new URL(location.href)
    url.searchParams.set("step", next)
    history.pushState(null, "", url)
    window.dispatchEvent(new Event(changed))
  }, [])

  return { screen, open }
}
