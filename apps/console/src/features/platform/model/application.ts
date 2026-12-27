/**
 * The Applications list: registered apps and installed apps in one shape.
 * @stability unstable
 * @since 0.0.1
 */
import { Installed } from "@envoyos/api/Installations"
import type { Application } from "@envoyos/protocol/Application"
import { Schema } from "effect"

import { installationRow } from "./installation.ts"

/**
 * One app. `id` is the slug that navigation uses. Installed apps carry their installation, whose `id` is the
 * installation UUID that policy, workloads and host requests address.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const ApplicationRow = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  host: Schema.String,
  version: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
  capabilities: Schema.Array(Schema.String),
  modelRoles: Schema.optional(Schema.Array(Schema.String)),
  installation: Schema.optional(Installed)
})

/**
 * A decoded app.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ApplicationRow = typeof ApplicationRow.Type

/**
 * An app as the Applications list shows it: with its state in words, when it was last opened and the version it can
 * update to.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ListedApplication = ApplicationRow & {
  readonly state: string
  readonly lastUsed?: number | null | undefined
  readonly update?: string | undefined
}

/**
 * Registered apps first, then installed apps. A registered app that is also installed shows once, as installed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function applicationRows(
  registered: ReadonlyArray<Application>,
  installed: ReadonlyArray<typeof Installed.Type>
): ReadonlyArray<ApplicationRow> {
  const slugs = new Set(installed.map((app) => app.slug))

  return [
    ...registered.filter((app) => !slugs.has(app.id)).map((app): ApplicationRow => ({
      id: app.id,
      name: app.name,
      host: app.host,
      capabilities: app.capabilities ?? [],
      ...app.modelRoles && { modelRoles: app.modelRoles }
    })),
    ...installed.map(installationRow)
  ]
}

/**
 * The address an app's policy and workloads use: the installation UUID of an installed app, or the slug of a
 * registered one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function policyId(app: ApplicationRow) {
  return app.installation?.id ?? app.id
}
