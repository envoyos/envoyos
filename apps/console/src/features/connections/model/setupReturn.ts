/**
 * A setup request can cross both owner sign-in and an external provider redirect.
 * @stability unstable
 * @since 0.0.1
 */
const destination = /^\/applications\/[a-z0-9-]+(?:#setup=[a-f0-9-]{36})?$/

type Reason = "login" | "provider"

/**
 * Remembers the app setup page to return to after `reason` for 15 minutes. Other paths clear it.
 * @internal
 */
export function rememberSetup(reason: Reason, path: string) {
  try {
    const key = "envoyos.setup." + reason

    if (destination.test(path)) sessionStorage.setItem(key, String(Date.now() + 900000) + " " + path)
    else sessionStorage.removeItem(key)
  } catch {
    // Storage is optional. The owner can always open the app from Applications.
  }
}

/**
 * The remembered setup page for `reason`, if it has not expired.
 * @internal
 */
export function setupReturn(reason: Reason) {
  try {
    const entry = sessionStorage.getItem("envoyos.setup." + reason)
    if (!entry) return

    const [expires, path] = entry.split(" ")
    if (Number(expires) > Date.now() && destination.test(path)) return path
  } catch {
    return undefined
  }
}
