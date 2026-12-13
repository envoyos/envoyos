/**
 * Host and origin policy for direct, proxy and share traffic.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ServerConfig } from "../../config/ServerConfig.ts"
import { identityAssets } from "./IdentityAssets.ts"

const extensionPaths = new Set([
  "/tide/devices/pair",
  "/tide/devices/me",
  "/tide/ingest",
  "/tide/overlay",
  "/tide/ask/conversations",
  "/tide/ask/run",
  "/tide/ask/check"
])

/**
 * The proxy preserves the browser Host. Forwarded headers never select a tenant.
 * Builds an origin predicate from the configured hosts and app proxy settings.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function origins(config: ServerConfig) {
  const api = "api." + config.domain + config.suffix
  const endpoints = new Map(config.apps.map((app) => [app.id, { host: app.host + config.suffix, proxy: app.proxy }]))

  return (host: string | undefined, path: string, origin: string | undefined) => {
    if (path === "/system/telemetry/webhook") {
      return host === "server:" + config.port && origin === undefined
    }

    if (path === "/mcp") {
      return host === "mcp." + config.domain + config.suffix && origin === undefined
    }

    if (host === "auth." + config.domain + config.suffix || host === "share." + config.domain + config.suffix) {
      if (origin !== undefined && origin !== "https://" + host) return false
      if (path === "/" || path === "/browser.js" || identityAssets.has(path ?? "") || path.startsWith("/identity/")) {
        return true
      }
      return host.startsWith("auth.")
        ? path === "/authorize"
        : path === "/search" || path.startsWith("/storage/") || path === "/login" || path === "/callback"
    }

    if (path === "/search" || path.startsWith("/storage/") || path.startsWith("/identity/")) return false
    if (path.startsWith("/worker/") || path.startsWith("/webhooks/")) return host === api && origin === undefined

    const endpoint = endpoints.get(path.split("/")[1])

    if (host !== api && (!endpoint?.proxy || host !== endpoint.host)) return false
    if (endpoint && path.startsWith("/tide/") && config.tideExtensionOrigin && origin === config.tideExtensionOrigin) {
      return extensionPaths.has(path) || /^\/tide\/ask\/conversations\/[^/]+\/angles\/[^/]+\/keep$/.test(path)
    }
    if (origin === undefined) return true
    if (origin === "https://" + host) return true

    if (host === api && path.startsWith("/system/")) {
      if (origin === "https://console." + config.domain + config.suffix) return true

      return ["/system/home", "/system/session", "/system/settings/ui.home"].includes(path) &&
        origin === "https://" + config.domain + config.suffix
    }

    return host === api && endpoint !== undefined && origin === "https://" + endpoint.host
  }
}
