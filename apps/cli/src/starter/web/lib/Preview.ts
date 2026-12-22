/**
 * The generated `web/src/lib/preview.ts`: the gate the production entry runs before preview's code loads.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `lib/preview.ts`, keyed by the app's id.
 * @internal
 */
export const previewGate = (id: string) => `const key = ${JSON.stringify("preview:" + id)}

const loopback = (hostname: string) =>
  hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".localhost")

// The scenario this tab previews, or null. ?preview=<scenario> turns preview on for the tab, ?preview=off turns it
// off, and only loopback hosts may preview, so a deployed app never serves made-up notes.
export function previewScenario() {
  if (!loopback(location.hostname)) return null

  const requested = new URLSearchParams(location.search).get("preview")

  try {
    if (requested === "off") sessionStorage.removeItem(key)
    else if (requested !== null) sessionStorage.setItem(key, requested)
    else return sessionStorage.getItem(key)
  } catch {
    // A browser that blocks storage still previews from an explicit address.
  }

  return requested === "off" ? null : requested
}
`
