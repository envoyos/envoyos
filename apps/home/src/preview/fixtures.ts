/**
 * What each read endpoint serves, built from the world. The server answers with these functions, and the fixture test
 * encodes each one through its endpoint's success schema in every scenario.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import type { dashboard, dashboardBootstrap } from "@envoyos/api/Dashboard"
import { previewOrigin } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"

import { ownerId } from "./cast.ts"
import type { World } from "./world/World.ts"

/**
 * Who the simulated server sees: the owner, recently verified or not, the guest who last signed in, or nobody.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Session = "owner" | "ownerStale" | "guest" | "signedOut"

/**
 * The Home summary the owner reads. A failed app stays on the launcher; its failed run and notice say why.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const home = (world: World) => ({
  apps: world.desktop.apps.map(({ desktop, host, id, name }) => ({ id, name, host, ...desktop && { desktop } })),
  inbox: world.activity.inbox,
  runs: world.activity.runs,
  approvals: world.activity.approvals,
  machines: world.desktop.machines
})

/**
 * Home's startup state for `session`, which must be signed in. A guest sees only the apps the owner shares, and only
 * those that are not failing.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const bootstrapFor = (world: World, session: Exclude<Session, "signedOut">): SystemBootstrap => {
  const guest = session === "guest"
    ? world.account.guests.find((candidate) => candidate.id === world.account.lastGuest) ?? world.account.guests[0]
    : undefined

  return {
    version: 1,
    actor: guest
      ? { id: guest.id, kind: "guest", fresh: true }
      : { id: world.account.owner?.id ?? ownerId, kind: "owner", fresh: session === "owner" },
    csrf: "preview",
    grants: ["home"],
    revision: "preview",
    display: { revision: 0, values: {} },
    format: { hourCycle: "h23" },
    origin: previewOrigin,
    ...guest && {
      guestApps: world.desktop.apps
        .filter((app) => guest.apps.includes(app.id) && app.state !== "failed")
        .map((app) => ({ id: app.id, name: app.name, href: "https://" + app.host, tester: false, expires: null }))
    }
  }
}

/**
 * Every read fixture, per group and endpoint.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const fixtures = {
  dashboard: { home },
  dashboardBootstrap: { bootstrap: (world: World) => bootstrapFor(world, "owner") }
} satisfies Testing.Fixtures<typeof dashboard | typeof dashboardBootstrap, World>
