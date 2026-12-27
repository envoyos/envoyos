/**
 * The runtime actions an owner takes on one managed app, with their names, what each one does and what it leaves.
 * @stability unstable
 * @since 0.0.1
 */
import type { DeploymentRequest, HostStatus, Managed, Request } from "@envoyos/protocol/Agent"

type App = typeof Managed.Type

/**
 * The next request of a chain, read from the latest report. `undefined` while the report does not show the finished
 * step yet: the host writes its receipt before its inventory.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type NextRequest = (host: typeof HostStatus.Type) => typeof Request.Type | undefined

/**
 * A request on one installed app, as opposed to installing one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type HostAction = Exclude<typeof DeploymentRequest.Type["action"], "apply" | "review" | "decline" | "install">

/**
 * The button and dialog title of each action.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const hostActionLabels: Record<HostAction, string> = {
  start: "Start",
  stop: "Pause",
  restart: "Restart",
  repair: "Repair",
  enable: "Turn on",
  disable: "Turn off",
  remove: "Uninstall",
  purge: "Delete data",
  configure: "Save settings",
  export: "Prepare download"
}

/**
 * What the owner reads while an action runs.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const hostActionProgress: Record<HostAction, string> = {
  start: "Starting",
  stop: "Pausing",
  restart: "Restarting",
  repair: "Repairing",
  enable: "Turning on",
  disable: "Turning off",
  remove: "Uninstalling",
  purge: "Deleting data",
  configure: "Saving settings",
  export: "Preparing the download"
}

/**
 * What each confirmation dialog says the action does. Settings open their own form, so they have no description.
 * The record is exhaustive, so a new action fails to compile until it has one.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const hostActionDescriptions: Record<
  Exclude<HostAction, "configure">,
  (app: Pick<App, "static">) => string
> = {
  start: () => "The app opens again with its saved settings.",
  stop: () => "The app and its background jobs stop until you start it again. Your data stays.",
  restart: () => "The app closes for a moment and starts again. Your data stays.",
  repair: () => "Downloads the installed version again and checks that it opens. Your data stays.",
  enable: () => "The app opens again with the permissions it has now.",
  disable: () => "The app stops and loses its access until you turn it on again. Your data stays.",
  remove: (app) =>
    app.static
      ? "The site goes offline. You can install it again later."
      : "The app stops and leaves your home screen. Its data stays on this server, so you can install it again later.",
  purge: (app) =>
    app.static
      ? "This deletes the site’s files from this server. You can’t undo it."
      : "This deletes the app’s database, restore points and files from this server. Backups stay. You can’t undo it.",
  export: () => "Makes a copy of the app’s database that you can download for 15 minutes. Files are not included."
}

/**
 * The actions that run at once. The rest stop the app or lose something, so they ask first.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const runsAtOnce = (action: HostAction) => action === "start" || action === "enable" || action === "export"

/**
 * The actions an app offers in the state it is in now.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function hostActionsOf(app: App): ReadonlyArray<HostAction> {
  const data = app.static ? [] : ["export"] as const
  if (app.status === "removed") return [...data, "purge"]
  if (app.status === "disabled") return [...data, "enable", "remove"]
  if (app.status !== "active") return []
  if (app.paused) return ["start", ...data, "disable", "remove"]

  return [
    app.running ? "restart" : "start",
    "stop",
    "repair",
    ...app.fields.length ? ["configure"] as const : [],
    ...data,
    "disable",
    "remove"
  ]
}

/**
 * The requests that uninstall an app. The host removes only an app that is off, so a running one is turned off first.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function uninstallRequests(
  { id, slug, revision, status }: App
): readonly [request: typeof Request.Type, next?: NextRequest] {
  if (status === "disabled") return [{ action: "remove", id, slug, revision }]

  return [{ action: "disable", id, slug, revision }, (host) => {
    const app = host.managed.find((item) => item.id === id)

    return app?.status === "disabled" ? { action: "remove", id, slug, revision: app.revision } : undefined
  }]
}

/**
 * Whether a host request acts on one installed app.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isHostAction = (action: string): action is HostAction => Object.hasOwn(hostActionLabels, action)
