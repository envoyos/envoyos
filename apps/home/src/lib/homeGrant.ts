import { origins } from "@envoyos/react/Branding"

// Verifying a passkey replaces the family cookie. A review, pairing or another app's
// callback must finish before Home can exchange that cookie for its own API grant.
const marker = "home.renew"

/** @internal */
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

/** @internal */
export function resumeHome(local: boolean) {
  try {
    if (localStorage.getItem(marker) !== "1") return
    localStorage.removeItem(marker)
  } catch {
    return
  }
  if (local) location.replace(origins("home").api + "/system/login?destination=home")
}
