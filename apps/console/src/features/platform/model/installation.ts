import type { Installed } from "@envoyos/api/Installations"

/** @internal */
export function installationRow(app: typeof Installed.Type) {
  return {
    id: app.slug,
    name: app.name,
    host: new URL(app.origin).host,
    version: app.version,
    status: app.status === "active" && !app.healthy ? "Unhealthy" : app.status,
    capabilities: app.grants,
    installation: app
  }
}
