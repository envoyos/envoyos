/**
 * The preview gate. Each app owns its states, fixtures and panel.
 * @stability unstable
 * @since 0.0.1
 */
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
