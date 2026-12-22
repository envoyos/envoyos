/**
 * Host and origin policy for direct, proxy and share traffic.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ServerConfig } from "../../config/ServerConfig.ts"

/**
 * How a request may be shared across origins.
 *
 * `"credentialed"` echoes the origin with credentials, `"public"` answers any origin with `*` and no
 * credentials, and `"denied"` refuses the request.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CorsMode = "credentialed" | "public" | "denied"

/**
 * The proxy preserves the browser Host. Forwarded headers never select a tenant.
 * Builds a CORS classifier from the configured hosts and app proxy settings.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function origins(config: ServerConfig) {
  const addresses = config.branding.origins
  const home = new URL(addresses.home).host
  const api = new URL(addresses.api).host
  const consoleHost = new URL(addresses.console).host
  const share = new URL(addresses.share).host
  const mcp = new URL(addresses.mcp).host
  const endpoints = new Map(config.apps.map((app) => [app.id, { host: app.host + config.suffix, proxy: app.proxy }]))

  const credentialed = (host: string | undefined, path: string, origin: string | undefined, url: string) => {
    // The handoff checks the proposed host and its single-use proof against the live host journal.
    if (path === "/identity/domain") return !!host && origin === "https://" + host
    if (path === "/installed/session" || path === "/installed/worker") return host === api && origin === undefined
    // A short-lived grant is the sole authority. No browser session participates.
    if (path === "/public/files") {
      if (host !== api) return false
      if (!origin) return true
      const url = URL.parse(origin)
      return url !== null && url.protocol === "https:" && url.origin === origin &&
        (url.host === home || url.host.endsWith("." + config.domain + config.suffix))
    }
    if (path === "/public/installation.json") return false
    if (path.startsWith("/public/branding/")) {
      return (host === api || host === home || host === consoleHost || host === share ||
        Array.from(endpoints.values()).some((entry) => entry.host === host)) &&
        (origin === undefined || origin === "https://" + host)
    }

    if (
      [
        "/mcp",
        "/oauth/authorize",
        "/oauth/token",
        "/.well-known/oauth-authorization-server",
        "/.well-known/oauth-protected-resource",
        "/.well-known/oauth-protected-resource/mcp"
      ].includes(path)
    ) {
      return host === mcp && origin === undefined
    }

    if (path === "/public/owner.png" || path === "/public/owner.json") {
      return (host === home || host === consoleHost) && (origin === undefined || origin === "https://" + host)
    }

    if (host === home || host === share) {
      if (origin !== undefined && origin !== "https://" + host) return false
      if (path.startsWith("/identity/")) return true

      return host === home
        ? path === "/auth/authorize"
        : path === "/search" || path.startsWith("/storage/") ||
          path === "/login" || path === "/callback" || path === "/telemetry/browser"
    }

    if (
      path === "/search" || path.startsWith("/storage/") || path.startsWith("/identity/") ||
      path === "/telemetry/browser"
    ) return false
    if (path.startsWith("/worker/") || path.startsWith("/webhooks/")) return host === api && origin === undefined

    const endpoint = endpoints.get(path.split("/")[1])

    if (host !== api && (!endpoint?.proxy || host !== endpoint.host)) return false
    if (path === "/system/wallpapers" || path === "/system/wallpapers/remove") {
      return host === api && origin === addresses.home
    }

    if (origin === undefined) return true
    if (origin === "https://" + host) return true

    if (host === api && path.startsWith("/system/")) {
      if (origin === addresses.console) return true

      if (origin !== addresses.home) return false
      if (path === "/system/live") return url === "/system/live?resource=widget"
      // The intent page reads and dispatches one intent by id.
      if (/^\/system\/intents\/[0-9a-f-]{36}(?:\/dispatch)?$/.test(path)) return true

      return [
        "/system/bootstrap/home",
        "/system/home",
        "/system/home/widget",
        "/system/home/handlers",
        "/system/ai/widget",
        "/system/session",
        "/system/settings/ui.home",
        "/system/intents/capture",
        "/system/operations",
        "/system/operations/run",
        "/system/search",
        "/system/activity",
        "/system/references/resolve"
      ].includes(path)
    }

    return host === api && endpoint !== undefined && origin === "https://" + endpoint.host
  }

  return (host: string | undefined, path: string, origin: string | undefined, url = path): CorsMode => {
    // Public branding carries no secrets, so credentials would only widen what a page can read.
    if (host === api && (path === "/public/installation.json" || path.startsWith("/public/branding/"))) {
      return "public"
    }

    return credentialed(host, path, origin, url) ? "credentialed" : "denied"
  }
}
