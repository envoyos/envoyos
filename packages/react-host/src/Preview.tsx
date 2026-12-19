/**
 * Local preview controls. Each app owns its states and fixtures.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, Suspense, useEffect, useState } from "react"

const Controls = lazy(() => import("./PreviewControls.tsx").then((module) => ({ default: module.PreviewControls })))

/** @internal */
export interface PreviewProps {
  app: string
  scenarios: Scenarios
  state: string
}

type Scenarios = Readonly<Record<string, string>>

/**
 * Activate only on loopback. Real handoffs always take precedence over a saved scenario.
 * @category previews
 * @stability unstable
 * @since 0.0.1
 */
export function previewState(app: string, scenarios: Scenarios, routes = false, previewFragment = false) {
  const { hostname, hash, search, pathname } = location
  if (hostname !== "localhost" && !hostname.endsWith(".localhost")) return null

  const parameters = new URLSearchParams(search)
  const requested = parameters.get("preview")
  const key = "workspace:preview:" + app

  const exit = hash && !(previewFragment && requested !== null) ||
    !routes && (pathname !== "/" || [...parameters.keys()].some((name) => name !== "preview")) ||
    requested === "off"
  let state = requested

  try {
    if (exit) sessionStorage.removeItem(key)
    else state ??= sessionStorage.getItem(key)
  } catch {
    // Browsers which disable storage can still use explicit preview URLs.
  }

  if (exit || state === null) return null

  const selected = Object.hasOwn(scenarios, state) ? state : Object.keys(scenarios)[0]!

  try {
    sessionStorage.setItem(key, selected)
  } catch {
    return selected
  }

  return selected
}

/**
 * Switch scenarios by reloading the app so in-memory fixture edits never leak between them.
 * @category previews
 * @stability unstable
 * @since 0.0.1
 */
export function PreviewPanel(props: PreviewProps) {
  // Listen while the controls chunk loads so an early shortcut still opens the panel.
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key !== ".") return
      event.preventDefault()
      setOpen((current) => !current)
    }

    window.addEventListener("keydown", toggle)
    return () => window.removeEventListener("keydown", toggle)
  }, [])

  return (
    <Suspense fallback={null}>
      <Controls {...props} open={open} setOpen={setOpen} />
    </Suspense>
  )
}
