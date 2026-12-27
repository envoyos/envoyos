/**
 * Pure transitions of installed apps: install, update, roll back, uninstall and owner changes. The platform actions
 * and the host requests both run them, so an install from the panel and one through the host review end the same.
 * @stability unstable
 * @since 0.0.1
 */
import type { Change as InstallationChange, Installed, LinkChange } from "@envoyos/api/Installations"
import * as Store from "@envoyos/preview/Store"
import type { HostReceipt, Managed, Review } from "@envoyos/protocol/Agent"
import { Conflict, Invalid, Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import { withDiagnostics } from "../world/diagnostics.ts"
import { candidateOf, catalogApps, catalogOf, digestOf, type Host, managedOf, receiptOf } from "../world/host.ts"
import { linksOf } from "../world/links.ts"
import { auditOf, installedOf, type PlatformSlice } from "../world/platform.ts"
import type { World } from "../world/World.ts"

type App = typeof Installed.Type

/**
 * `world` with its platform slice patched.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withPlatform = (world: World, patch: Partial<PlatformSlice>): World => ({
  ...world,
  platform: { ...world.platform, ...patch }
})

/**
 * `world` with its host report changed. A server without a host agent keeps `null`.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withHost = (world: World, update: (host: Host) => Host): World =>
  world.platform.host ? withPlatform(world, { host: withDiagnostics(update(world.platform.host), world.now) }) : world

/**
 * The index of the next receipt the host writes. It counts every receipt the host ever wrote, so replay gives the
 * same id.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const nextReceipt = (host: Host) => 10_000 + host.history.length

/**
 * Record a host receipt, newest first, under `id` when the request named one. `results` are those of a settings batch.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withReceipt = (
  world: World,
  action: string,
  message: string,
  phase: typeof HostReceipt.Type["phase"] = "complete",
  id?: string,
  results?: typeof HostReceipt.Type["results"]
): World =>
  withHost(world, (host) => {
    const receipt = receiptOf(world.cast, nextReceipt(host), world.now, action, message, phase)

    return { ...host, history: [{ ...receipt, ...id && { id }, ...results && { results } }, ...host.history] }
  })

/**
 * The live hint for a changed installation.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const appEvent = (id: string, name: string): Store.Event => ({ resource: "application", id, name })

/**
 * The installation `id`, or `Missing`.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const findApp = (world: World, id: string): Result.Result<App, Missing> => {
  const app = world.platform.installed.find((candidate) => candidate.id === id)

  return app ? Result.succeed(app) : Result.fail(new Missing({}))
}

const audited = (world: World, app: App, action: string, reason: string, previous: number) => {
  const history = world.platform.audits[app.id] ?? { retentionDays: 90, events: [] }

  return {
    ...world.platform.audits,
    [app.id]: {
      ...history,
      events: [
        {
          at: world.now,
          actor: "Owner",
          action,
          target: app.slug,
          reason,
          outcome: "success",
          requestId: previewId("operation", 3000 + history.events.length),
          digest: digestOf(app.slug + "@" + app.version),
          grants: app.grants,
          previousRevision: previous,
          revision: app.revision
        },
        ...history.events
      ]
    }
  }
}

/**
 * Replace the installation `next.id` and record `action` in its audit.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const replaceApp = (world: World, next: App, action: string, reason: string, previous: number): World =>
  withPlatform(world, {
    installed: world.platform.installed.map((app) => app.id === next.id ? next : app),
    audits: audited(world, next, action, reason, previous)
  })

/**
 * Change the host's view of the app `id`.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withManaged = (
  world: World,
  id: string,
  update: (app: typeof Managed.Type) => typeof Managed.Type
): World =>
  withHost(world, (host) => ({ ...host, managed: host.managed.map((app) => app.id === id ? update(app) : app) }))

/**
 * `app` with the optional grants an approved review chose. The grants it needs, and those its links need, stay.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withChosenGrants = (app: App, chosen: ReadonlyArray<string>): App => ({
  ...app,
  grants: [
    ...app.grants.filter((grant) => !app.optional.includes(grant)),
    ...app.optional.filter((grant) => chosen.includes(grant))
  ]
})

/**
 * Install the catalog app `slug` with the optional grants in `chosen`, or its usual ones, recorded as the host request `action`. `Missing` when the
 * catalog has no such app, `Conflict` when it is installed already.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const install = (
  world: World,
  slug: string,
  action = "apply",
  chosen?: ReadonlyArray<string>
): Result.Result<Store.Change<World>, Missing | Conflict> => {
  const index = catalogApps.findIndex((app) => app.slug === slug)
  const entry = catalogApps[index]

  if (!entry) return Result.fail(new Missing({}))
  if (world.platform.installed.some((app) => app.slug === slug)) return Result.fail(new Conflict({}))

  // An app the owner uninstalled keeps its id and its data on the host, so a reinstall takes both back.
  const kept = world.platform.host?.managed.find((item) => item.slug === slug)
  const id = kept?.id ?? previewId("app", 200 + index)
  const cast = { id, ...entry, publisher: "Studio North", web: true }
  const usual = installedOf({ ...cast, status: "active", healthy: true }, null)
  const app = chosen ? withChosenGrants(usual, chosen) : usual
  const installed = [...world.platform.installed, app]
  const next = withPlatform(world, {
    installed,
    audits: { ...world.platform.audits, [app.id]: auditOf(app, world.now) },
    workloads: [...world.platform.workloads, {
      app: app.id,
      capabilities: ["storage", "mcp", "search", "apps"],
      blocked: [],
      storage: { stored: 0, reserved: 0, limit: 10_000_000_000 },
      runs: [],
      schedules: []
    }]
  })
  const hosted = withHost(next, (host) => ({
    ...host,
    review: null,
    managed: [
      ...host.managed.filter((item) => item !== kept),
      managedOf({ ...cast, status: "active", healthy: true }, "1.0.0", host.managed.length)
    ],
    catalog: catalogOf(installed.map((item) => item.slug))
  }))

  return Store.change(withReceipt(hosted, action, "Installed " + app.name + "."), appEvent(app.id, "installed"))
}

/**
 * Uninstall `id` as the host does: the app leaves the installations and returns to the catalog, and the host keeps its
 * database until a purge.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const remove = (world: World, id: string): Result.Result<Store.Change<World>, Missing> => {
  const managed = world.platform.host?.managed.find((item) => item.id === id)

  return Result.map(uninstall(world, id), (change) => ({
    ...change,
    world: withHost(change.world, (host) => ({
      ...host,
      managed: [
        ...host.managed,
        ...managed ? [{ ...managed, revision: managed.revision + 1, status: "removed", running: false }] : []
      ]
    }))
  }))
}

/**
 * Remove the installation `id` and its host app, workloads and audit. The app returns to the catalog.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const uninstall = (world: World, id: string): Result.Result<Store.Change<World>, Missing> =>
  Result.map(findApp(world, id), (app) => {
    const installed = world.platform.installed.filter((item) => item.id !== id)
    const { [id]: _removed, ...audits } = world.platform.audits
    const next = withHost(
      withPlatform(world, {
        installed,
        audits,
        // An uninstalled caller's links go with it. Links to it stay and show as unavailable.
        links: world.platform.links.filter((link) => link.caller.id !== id),
        workloads: world.platform.workloads.filter((workload) => workload.app !== id)
      }),
      (host) => ({
        ...host,
        managed: host.managed.filter((item) => item.id !== id),
        catalog: catalogOf(installed.map((item) => item.slug)),
        ...host.updates && {
          updates: { ...host.updates, items: host.updates.items.filter((item) => item.id !== id) }
        }
      })
    )

    return { world: withReceipt(next, "remove", "Removed " + app.name + "."), events: [appEvent(id, "removed")] }
  })

/**
 * Apply the waiting update of the installation `id`. With the update fault armed the new image fails its health
 * check: the host keeps the old version and records the failure.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const update = (
  world: World,
  id: string,
  chosen?: ReadonlyArray<string>
): Result.Result<Store.Change<World>, Missing> => {
  const managed = world.platform.host?.managed.find((app) => app.id === id)
  const app = world.platform.installed.find((item) => item.id === id)

  if (!managed || !app) return Result.fail(new Missing({}))

  const candidate = world.platform.host?.updates?.items.find((item) => item.id === id) ?? candidateOf(managed)
  if (world.platform.faults.update) {
    const failed = withHost(world, (host) => ({
      ...host,
      ...host.updates && {
        updates: { ...host.updates, errors: [app.name + ": the new image failed its health check."] }
      }
    }))
    const message = "Update of " + app.name + " failed its health check. " + app.version + " is still running."

    return Store.change(withReceipt(failed, "update", message, "failed"), appEvent(id, "updateFailed"))
  }

  const next = {
    ...chosen ? withChosenGrants(app, chosen) : app,
    version: candidate.version,
    revision: app.revision + 1
  }
  const updated = withHost(
    withManaged(replaceApp(world, next, "update", "Updated to " + candidate.version, app.revision), id, (item) => ({
      ...item,
      version: candidate.version,
      revision: item.revision + 1,
      rollback: { version: item.version, digest: digestOf(item.slug + "@" + item.version), grants: app.grants }
    })),
    (host) => ({
      ...host,
      ...host.updates && {
        updates: { ...host.updates, errors: [], items: host.updates.items.filter((item) => item.id !== id) }
      }
    })
  )

  return Store.change(
    withReceipt(updated, "update", "Updated " + app.name + " to " + candidate.version + "."),
    appEvent(id, "updated")
  )
}

/**
 * Return the installation `id` to the version before its last update. `Conflict` when it has none.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const rollback = (world: World, id: string): Result.Result<Store.Change<World>, Missing | Conflict> => {
  const managed = world.platform.host?.managed.find((app) => app.id === id)
  const app = world.platform.installed.find((item) => item.id === id)

  if (!managed || !app) return Result.fail(new Missing({}))
  if (!managed.rollback) return Result.fail(new Conflict({}))

  const version = managed.rollback.version
  const next = { ...app, version, revision: app.revision + 1 }
  const { rollback: _used, ...rest } = managed
  const rolled = withManaged(
    replaceApp(world, next, "rollback", "Rolled back to " + version, app.revision),
    id,
    () => ({ ...rest, version, revision: managed.revision + 1 })
  )

  return Store.change(
    withReceipt(rolled, "rollback", "Rolled " + app.name + " back to " + version + "."),
    appEvent(id, "rolledBack")
  )
}

/**
 * Apply an owner's revision-checked change to the installation `id`. A stale revision fails `Conflict`.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const change = (
  world: World,
  id: string,
  request: typeof InstallationChange.Type
): Result.Result<Store.Change<World>, Missing | Conflict> =>
  Result.flatMap(findApp(world, id), (app) => {
    if (request.revision !== app.revision) return Result.fail(new Conflict({}))

    const next: App = {
      ...app,
      revision: app.revision + 1,
      ...request.action === "rename"
        ? { name: request.name, nameSource: "owner" as const }
        : request.action === "reset"
        ? { name: app.defaultName, nameSource: "publisher" as const }
        : request.action === "grants"
        ? { grants: request.grants }
        : request.action === "disable"
        ? { status: "disabled" as const, canEnable: true }
        : { status: "active" as const, canEnable: false }
    }
    const changed = replaceApp(world, next, request.action, "Changed in Console", app.revision)
    const hosted = withManaged(changed, id, (item) => ({
      ...item,
      revision: next.revision,
      status: next.status,
      running: next.status === "active" && !item.paused
    }))

    return Store.change(hosted, appEvent(id, request.action))
  })

const linkReason = (
  link: {
    readonly provider: { readonly slug: string }
    readonly kind: string
    readonly name: string
    readonly version: number
  }
) => link.provider.slug + " " + link.kind + " " + link.name + (link.version ? " v" + link.version : "")

/**
 * Apply the links an approved review grants: the caller's selected uses that it does not hold yet, and the pending
 * requests to the reviewed app it confirms. Each grant is recorded in the caller's audit.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withReviewedLinks = (world: World, review: typeof Review.Type): World => {
  const { installed } = world.platform
  const caller = installed.find((app) => app.slug === review.slug)
  if (!caller) return world

  const held = world.platform.links.filter((link) => link.caller.id === caller.id)
  const chosen = review.uses.filter((use) => use.selected)
  const index = installed.findIndex((app) => app.id === caller.id)
  const added = linksOf(caller, installed, chosen, world.now, 2000 + index * 10).filter((link) =>
    !held.some((row) => row.provider.slug === link.provider.slug && row.kind === link.kind && row.name === link.name)
  )

  const links = [...world.platform.links, ...added].map((link) =>
    review.confirm.includes(link.id) && link.status === "pending"
      ? { ...link, status: "granted" as const, revision: link.revision + 1, grantedAt: world.now }
      : link
  )
  const granted = links.filter((link) =>
    link.status === "granted" && (added.includes(link) || review.confirm.includes(link.id))
  )

  return granted.reduce((next, link) => {
    const app = installed.find((item) => item.id === link.caller.id)

    return app
      ? withPlatform(next, { audits: audited(next, app, "link.grant", linkReason(link), app.revision) })
      : next
  }, withPlatform(world, { links }))
}

/**
 * Revoke, confirm or switch the mode of the link `link`, seen from the app page of installation `id`. Only an
 * operation can ask and only an event subscription can pause, so another mode fails `Invalid`. A stale revision, a
 * revoked link or an unchanged mode fails `Conflict`. Confirming needs the provider installed and active.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const changeLink = (
  world: World,
  id: string,
  linkId: string,
  request: typeof LinkChange.Type
): Result.Result<Store.Change<World>, Missing | Conflict | Invalid> => {
  const app = world.platform.installed.find((item) => item.id === id)
  const link = app &&
    world.platform.links.find((row) => row.id === linkId && (row.caller.id === id || row.provider.slug === app.slug))
  if (!app || !link) return Result.fail(new Missing({}))

  const modes = link.kind === "operation" ? ["allow", "ask"] : link.kind === "events" ? ["allow", "paused"] : []
  if (request.action === "mode" && !modes.includes(request.mode)) return Result.fail(new Invalid({ field: "mode" }))

  const provider = world.platform.installed.find((item) => item.slug === link.provider.slug)
  if (
    link.revision !== request.revision || link.status === "revoked" ||
    (request.action === "mode" && link.mode === request.mode) ||
    (request.action === "confirm" && (link.status !== "pending" || provider?.status !== "active"))
  ) return Result.fail(new Conflict({}))

  const next = {
    ...link,
    revision: link.revision + 1,
    ...request.action === "mode"
      ? { mode: request.mode }
      : request.action === "revoke"
      ? { status: "revoked" as const, revokedAt: world.now }
      : { status: "granted" as const, grantedAt: world.now }
  }
  const caller = world.platform.installed.find((item) => item.id === link.caller.id) ?? app
  const action = request.action === "mode" ? "link.mode" : request.action === "revoke" ? "link.revoke" : "link.grant"
  const changed = withPlatform(world, {
    links: world.platform.links.map((row) => row.id === link.id ? next : row),
    audits: audited(world, caller, action, linkReason(link), caller.revision)
  })

  return Store.change(changed, appEvent(caller.id, action))
}
