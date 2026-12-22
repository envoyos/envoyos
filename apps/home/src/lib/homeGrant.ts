/**
 * Home renews its API grant after the owner returns from a passkey review, a pairing or another app's callback.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"

// Verifying a passkey replaces the family cookie. A review, pairing or another app's
// callback must finish before Home can exchange that cookie for its own API grant.
const marker = "home.renew"

/**
 * Tell other tabs the identity changed, and mark whether Home must renew its grant when the owner comes back.
 * @internal
 */
export function renewOnReturn(required: boolean) {
  if ("BroadcastChannel" in window) {
    const channel = new BroadcastChannel("envoyos.identity")
    channel.postMessage("changed")
    channel.close()
  }

  try {
    if (required) localStorage.setItem(marker, "1")
    else localStorage.removeItem(marker)
  } catch {
    // Sign in remains available in the desktop menu if browser storage is blocked.
  }
}

/**
 * Clear the renewal mark. On a local origin, send the owner through sign-in to get a fresh Home grant.
 * @internal
 */
export function resumeHome(local: boolean) {
  try {
    if (localStorage.getItem(marker) !== "1") return
    localStorage.removeItem(marker)
  } catch {
    return
  }

  if (local) location.replace(origins("home").api + "/system/login?destination=home")
}
