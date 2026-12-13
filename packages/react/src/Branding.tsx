/**
 * Read the public identity once, before sessions or application routes load.
 * @stability unstable
 * @since 0.0.1
 */
import { browserBranding } from "@envoyos/protocol/Branding"

/** @internal */
export const installation = browserBranding()

/**
 * Static builds use the first host label as the application subdomain.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function origins(surface: "home" | "app") {
  if (installation) return installation.origins

  const host = surface === "home" ? location.host : location.host.replace(/^[^.]+\./, "")
  return {
    api: "https://api." + host,
    home: "https://" + host,
    account: "https://" + host + "/auth",
    console: "https://console." + host
  }
}
