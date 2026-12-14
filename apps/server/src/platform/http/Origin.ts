/**
 * Host and origin policy for direct, proxy and share traffic.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ServerConfig } from "../../config/ServerConfig.ts"

/**
 * The proxy preserves the browser Host. Forwarded headers never select a tenant.
 * Builds an origin predicate from the configured hosts and app proxy settings.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function origins(config: ServerConfig) {
  const home = config.domain + config.suffix
  const api = "api." + home
  const endpoints = new Map(config.apps.map((app) => [app.id, { host: app.host + config.suffix, proxy: app.proxy }]))

  return (host: string | undefined, path: string, origin: string | undefined, extensionAllowed = false) => {
    if (path === "/installed/session") return host === api && origin === undefined
    if (path === "/public/installation.json") {
      return host === api &&
        (origin === undefined || origin === "https://" + api || origin.startsWith("chrome-extension://"))
    }
    if (path.startsWith("/public/branding/")) {
      return (host === api || host === home || host === "console." + home || host === "share." + home ||
        Array.from(endpoints.values()).some((entry) => entry.host === host)) &&
        (origin === undefined || origin === "https://" + host)
    }

    if (path === "/system/telemetry/webhook") {
      return host === "server:" + config.port && origin === undefined
    }

    if (path === "/mcp") {
      return host === "mcp." + config.domain + config.suffix && origin === undefined
    }

    if (path === "/public/owner.png" || path === "/public/owner.json") {
      return (host === home || host === "console." + home) && (origin === undefined || origin === "https://" + host)
    }

    if (host === home || host === "share." + home) {
      if (origin !== undefined && origin !== "https://" + host) return false
      if (path.startsWith("/identity/")) return true

      return host === home
        ? path === "/auth/authorize"
        : path === "/search" || path.startsWith("/storage/") ||
          path === "/login" || path === "/callback"
    }

    if (path === "/search" || path.startsWith("/storage/") || path.startsWith("/identity/")) return false
    if (path.startsWith("/worker/") || path.startsWith("/webhooks/")) return host === api && origin === undefined

    const endpoint = endpoints.get(path.split("/")[1])

    if (host !== api && (!endpoint?.proxy || host !== endpoint.host)) return false
    if (endpoint && extensionAllowed) return true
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
