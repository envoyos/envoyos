import type { ServerConfig } from "../../config/ServerConfig.ts"

// The proxy preserves the browser Host. Forwarded headers never select a tenant.
export function origins(config: ServerConfig) {
  const api = "api." + config.domain + config.suffix
  const endpoints = new Map(config.apps.map((app) => [app.id, { host: app.host + config.suffix, proxy: app.proxy }]))
  return (host: string | undefined, path: string, origin: string | undefined) => {
    if (host === "auth." + config.domain + config.suffix || host === "share." + config.domain + config.suffix) {
      if (origin !== undefined && origin !== "https://" + host) return false
      if (path === "/" || path === "/browser.js" || path.startsWith("/identity/")) return true
      return host.startsWith("auth.")
        ? path === "/authorize"
        : path === "/search" || path.startsWith("/storage/") || path === "/login" || path === "/callback"
    }
    if (path === "/search" || path.startsWith("/storage/") || path.startsWith("/identity/")) return false
    const endpoint = endpoints.get(path.split("/")[1])
    if (host !== api && (!endpoint?.proxy || host !== endpoint.host)) return false
    if (origin === undefined) return true
    if (origin === "https://" + host) return true
    return host === api && endpoint !== undefined && origin === "https://" + endpoint.host
  }
}
