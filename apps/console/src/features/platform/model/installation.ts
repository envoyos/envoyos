/**
 * Console projections and actions for an installed application.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import type { Agent, Managed } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"

/**
 * The collection row for an installed app. An active app that fails its health check shows as unhealthy.
 * @internal
 */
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

/**
 * Whether the host is still restoring the app `id`.
 * @internal
 */
export function restoring(host: typeof Agent.Type, id: string) {
  return host.restores?.some((row) => row.id === id && restoreActive(row.stage)) ?? false
}

/**
 * The host state of an active app. A paused app was stopped by the owner. A sleeping app was stopped by the host
 * until its next job is due.
 * @internal
 */
export function runtimeState(app: typeof Managed.Type) {
  return app.paused ? "Paused" : app.sleeping ? "Sleeping" : app.running ? "Running" : "Stopped"
}
