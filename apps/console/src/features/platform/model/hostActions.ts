/**
 * The runtime actions an owner takes on one managed app, with their names and what each one does.
 * @stability unstable
 * @since 0.0.1
 */
import type { DeploymentRequest, Managed } from "@envoyos/protocol/Agent"

/**
 * A request on one installed app, as opposed to a review, an approval or a decline.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type HostAction = Exclude<typeof DeploymentRequest.Type["action"], "apply" | "review" | "decline">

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
  enable: "Enable",
  disable: "Disable",
  remove: "Uninstall",
  purge: "Delete permanently",
  configure: "Save settings",
  export: "Export database"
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
  (app: Pick<typeof Managed.Type, "static">) => string
> = {
  start: () => "Start the app with its saved settings and reopen its address.",
  stop: () => "Pause this workload and close its route. Keep the installation and its permissions.",
  restart: () => "Restart the current version with its saved settings. No update or migration will run.",
  repair: () => "Pull the approved image again and check the route and health.",
  enable: () => "Restore the app’s address and access with its current permissions.",
  disable: (app) =>
    app.static
      ? "Stop serving the static site."
      : "Revoke access, stop the app and remove its route. The database stays in place.",
  remove: (app) =>
    app.static
      ? "Remove the static site from the edge."
      : "Remove the container and revoke grants. Keep the database and stored files for reinstall.",
  purge: (app) =>
    app.static
      ? "This permanently deletes the host files."
      : "This permanently deletes the database, app recovery points and host files. Core retires this app’s files and cancels pending uploads. Backups remain.",
  export: () => "Create a private database download for 15 minutes. Stored files are separate."
}
