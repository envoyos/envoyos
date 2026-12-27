/**
 * What each read endpoint serves, built from the world. The server answers with these functions, and the fixture test
 * encodes each one through its endpoint's success schema in every scenario.
 * @stability unstable
 * @since 0.0.1
 */
import type { dashboard } from "@envoyos/api/Dashboard"
import type { notifications, systemPush } from "@envoyos/api/Notifications"
import type { operations } from "@envoyos/api/Operations"
import type { DashboardBootstrap, dashboardBootstrap } from "@envoyos/api/Overview"
import type { setup } from "@envoyos/api/Setup"
import { previewOrigin } from "@envoyos/client/Connection"
import type * as Testing from "@envoyos/preview/Testing"
import { type InstallationId, PrincipalId } from "@envoyos/sdk/Identifiers"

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
  apps: world.desktop.apps.map(({ desktop, host, id, installation, name }) => ({
    id,
    // Preview apps install under their manifest id.
    manifest: id,
    // The server names the installation only for an app with a live widget it can render or act on.
    ...desktop?.widgets?.some((widget) => widget.kind === "live" && (widget.provider || widget.actions?.length)) &&
      { installation: installation as InstallationId, revision: 1 },
    name,
    host,
    ...desktop && { desktop },
    origin: "https://" + host
  })),
  // The server reads the newest 12 of each feed and 24 machines.
  inbox: world.activity.inbox.slice(0, 12),
  runs: world.activity.runs.slice(0, 12),
  approvals: world.activity.approvals.slice(0, 12),
  machines: world.desktop.machines.slice(0, 24)
})

/**
 * The Journal writing goal widget's values for `notebook`.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const goalSnapshot = (world: World, notebook: string) => {
  const done = world.desktop.goals[notebook] === true
  const words = done ? 500 : notebook === "Travel" ? 180 : 350

  return {
    values: { pace: words + " of 500 words", goal: words / 5, done, history: [110, 400, 230, 220, 530, 340, words] }
  }
}

/**
 * Home's startup state for `session`, which must be signed in. A guest sees only the apps the owner shares, and only
 * those that are not failing.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const bootstrapFor = (world: World, session: Exclude<Session, "signedOut">): DashboardBootstrap => {
  const guest = session === "guest"
    ? world.account.guests.find((candidate) => candidate.id === world.account.lastGuest) ?? world.account.guests[0]
    : undefined

  return {
    version: 1,
    actor: guest
      ? { id: PrincipalId.make(guest.id), kind: "guest", fresh: true }
      : { id: PrincipalId.make(world.account.owner?.id ?? ownerId), kind: "owner", fresh: session === "owner" },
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
 * The setup state. The first app counts as soon as the desktop shows one.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const setupState = ({ desktop, setup: { state } }: World) => ({
  ...state,
  steps: state.steps.map((item) =>
    item.step === "app" && desktop.apps.length > 0 ? { ...item, status: "done" as const } : item
  )
})

/**
 * Every read fixture, per group and endpoint.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const fixtures = {
  dashboard: { home },
  dashboardBootstrap: { bootstrap: (world: World) => bootstrapFor(world, "owner") },
  notifications: { channels: (world: World) => world.notifications.channels },
  operations: { list: (world: World) => world.shell.operations },
  setup: { state: setupState, telegram: (world: World) => world.setup.state.telegram },
  // Any key works: the simulated device never reaches a push service.
  "push:system": { key: (_: World) => ({ publicKey: "preview-vapid-public-key" }) }
} satisfies Testing.Fixtures<
  | typeof dashboard
  | typeof dashboardBootstrap
  | typeof notifications
  | typeof operations
  | typeof setup
  | typeof systemPush,
  World
>
