/**
 * Console projections and actions for an installed application.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import type { Agent } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"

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

/** @internal */
export function restoring(host: typeof Agent.Type, id: string) {
  return host.restores?.some((row) => row.id === id && restoreActive(row.stage)) ?? false
}
