/**
 * Read the public identity once, before sessions or application routes load.
 * @stability unstable
 * @since 0.0.1
 */
import { Branding } from "@envoyos/sdk/Branding"
import { Schema } from "effect"

export { brandImageAt } from "@envoyos/sdk/Branding"

const embedded = typeof document === "undefined" ? undefined : document.getElementById("os-installation")?.textContent

/**
 * Validated public metadata, absent for standalone apps and previews.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const installation = embedded ? Schema.decodeUnknownSync(Schema.fromJsonString(Branding))(embedded) : undefined

/**
 * Show only applications the session can launch. Servers authorize each visit.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function launcher(allowed: ReadonlyArray<string>, identity: Branding | undefined = installation) {
  const ids = new Set(allowed)
  return Object.values(identity?.apps ?? {}).filter((app) => ids.has(app.id))
}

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
