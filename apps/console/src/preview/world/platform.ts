/**
 * The platform slice: the release, the registered applications and the installations. Domain A extends it with
 * releases, updates, host health, sleeping apps, domains, machines and deployments.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import type { Application } from "@envoyos/protocol/Application"
import { platformVersion } from "@envoyos/protocol/Version"
import { InstallationId } from "@envoyos/sdk/Identifiers"

import type { Cast } from "../cast.ts"
import type { Served } from "../served.ts"

/**
 * The platform slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PlatformSlice {
  readonly release: Served<"system", "status">
  readonly applications: ReadonlyArray<Application>
  readonly installed: ReadonlyArray<typeof Installed.Type>
}

const hour = 3_600_000

/**
 * Build the platform slice from the cast.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const platform = (cast: Cast, now: number): PlatformSlice => ({
  release: { version: platformVersion, revision: "preview", ready: true, capabilities: [] },
  applications: [],
  installed: cast.platform.apps.map((app, index) => ({
    id: InstallationId.make(app.id),
    slug: app.slug,
    name: app.name,
    defaultName: app.name,
    nameLocked: false,
    web: app.web,
    canEnable: app.status === "disabled",
    nameSource: "publisher",
    origin: "https://" + app.slug + ".example.com",
    version: "1.0.0",
    publisher: app.publisher,
    status: app.status,
    revision: 1,
    grants: [],
    required: [],
    optional: [],
    healthy: app.healthy,
    lastUsed: now - (index + 1) * hour
  }))
})
