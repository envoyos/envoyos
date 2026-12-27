/**
 * Console projections and actions for an installed application.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import type { Agent, Managed } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"
import type { StatusKind } from "@envoyos/ui/status"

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

const kinds: Readonly<Record<string, StatusKind>> = {
  Running: "success",
  Sleeping: "paused",
  Paused: "paused",
  "Turned off": "paused",
  Stopped: "failed",
  "Not responding": "failed",
  "Built in": "neutral",
  provisioning: "running",
  failed: "failed",
  removed: "canceled"
}

/**
 * The state of an app in the owner's words. The host knows more than the server: a paused app fails its health check
 * on purpose, and a sleeping app starts by itself when a job is due.
 * @internal
 */
export function appState(app: { readonly status?: string | undefined }, managed?: typeof Managed.Type) {
  const runtime = managed?.status === "active" ? runtimeState(managed) : "Running"
  if (runtime !== "Running") return runtime
  if (app.status === "disabled") return "Turned off"
  if (app.status === "Unhealthy") return "Not responding"

  return app.status === "active" ? "Running" : app.status ?? "Built in"
}

/**
 * How `appState` draws. A running app is in order, not in progress.
 * @internal
 */
export const appStateKind = (state: string): StatusKind | undefined => kinds[state]
