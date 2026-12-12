import type { ServerConfig } from "../../config/ServerConfig.ts"

// The proxy preserves the browser Host. Forwarded headers never select a tenant.
export function origins(config: ServerConfig) {
  const api = "api." + config.domain + config.suffix
  const endpoints = new Map(config.apps.map((app) => [app.id, { host: app.host + config.suffix, proxy: app.proxy }]))
  return (host: string | undefined, path: string, origin: string | undefined) => {
    const endpoint = endpoints.get(path.split("/")[1])
    if (host !== api && (!endpoint?.proxy || host !== endpoint.host)) return false
    if (origin === undefined) return true
    if (origin === "https://" + host) return true
    return host === api && endpoint !== undefined && origin === "https://" + endpoint.host
  }
}
