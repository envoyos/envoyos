/**
 * Owner grants between installed applications. A caller declares what it uses from each provider in its manifest. The
 * owner grants those uses in the caller's review, confirms pending ones in the provider's review, and revokes or
 * narrows them on the app page. A granted link pins the provider's publisher and, for an operation, its contract
 * digest, so a provider from another publisher or with a changed contract matches no grant.
 * @stability unstable
 * @since 0.0.1
 */
import { blocked } from "@envoyos/database/Capabilities"
import { CurrentTransaction } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import type { Link } from "@envoyos/protocol/Agent"
import { Forbidden, FreshSignInRequired, Invalid } from "@envoyos/sdk/Errors"
import { type InstallationId, Uuid } from "@envoyos/sdk/Identifiers"
import type { Provided } from "@envoyos/sdk/Operations"
import { and, asc, eq, inArray, or, type SQL } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { Conflict, type Installation, record } from "./Registry.ts"
import { appLinks, installations } from "./Schema.ts"
import {
  capabilities,
  contract,
  displayName,
  installed,
  key,
  offers,
  provided,
  providers,
  type Target
} from "./Uses.ts"

/**
 * A link row as stored.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AppLink = typeof appLinks.$inferSelect

/**
 * Where a link stands for its caller now. `blocked` is a granted link the runtime refuses because the `apps` kill
 * switch blocks either app or the caller no longer holds the link's capability. `unavailable` is a granted link whose
 * provider is not running, comes from another publisher, or no longer offers the same contract.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Status = "granted" | "pending" | "revoked" | "blocked" | "unavailable"

const label = (link: Target) =>
  link.provider + " " + link.kind + " " + link.name + (link.version ? " v" + link.version : "")

const running = (row: Installation) => row.status === "active" && row.healthy && !row.restoring

const bump = Effect.fnUntraced(function*(row: AppLink, patch: Partial<AppLink>) {
  const tx = yield* CurrentTransaction

  const [next] = yield* tx.update(appLinks).set({ ...patch, revision: row.revision + 1 }).where(
    eq(appLinks.id, row.id)
  ).returning()
  if (!next) return yield* new Conflict()

  return next
})

// A grant pins the provider's publisher and contract at the moment the owner approves it.
const pin = Effect.fnUntraced(function*(provider: Installation, link: Target) {
  const { now } = yield* RequestContext

  return {
    state: "granted" as const,
    publisher: provider.publisher,
    contract: contract(provider.release.manifest, link),
    grantedAt: now,
    revokedAt: null
  }
})

// Granted, from the provider's current publisher and with the contract it offers now.
const matches = (row: AppLink, provider: Installation | undefined) =>
  row.state === "granted" && installed(provider) && provider.publisher === row.publisher &&
  offers(provider.release.manifest, row) && contract(provider.release.manifest, row) === row.contract

/**
 * Applies an activated plan's links. For the activated app as a caller, its links become exactly `links`: a link the
 * plan drops is revoked, a new, pending or revoked link is granted when its provider is installed and offers it, and
 * pending otherwise. A granted link that no longer matches its provider, such as one now from another publisher, goes
 * back to pending rather than re-pinning, so the owner confirms it. For the app as a provider, each pending request in
 * `confirmations` is granted. Every grant pins the provider's publisher and contract, bumps the row's revision and
 * writes a `link.grant` history row to the caller. Revoking a granted link writes `link.revoke`.
 * @internal
 */
export const grant = Effect.fn("Links.grant")(function*(
  next: Installation,
  links: ReadonlyArray<Link>,
  confirmations: ReadonlyArray<string>
) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const existing = yield* tx.select().from(appLinks).where(eq(appLinks.caller, next.id)).for("update")
  const rows = new Map(existing.map((row) => [key(row), row]))
  const wanted = new Set(links.map(key))
  const found = yield* providers(links.map((link) => link.provider))

  for (const row of existing) {
    if (wanted.has(key(row)) || row.state === "revoked") continue

    yield* bump(row, { state: "revoked", revokedAt: now })
    if (row.state === "granted") yield* record(next, "link.revoke", next.revision, label(row))
  }

  for (const link of links) {
    const row = rows.get(key(link))
    const provider = found.get(link.provider)
    const available = installed(provider) && offers(provider.release.manifest, link)

    // A review never pauses a subscription, so an update keeps the pause the owner set on the app page.
    const mode = row?.mode === "paused" && row.state !== "revoked" ? row.mode : link.mode

    if (row && matches(row, provider)) {
      if (row.mode === mode) continue

      yield* bump(row, { mode })
      yield* record(next, "link.mode", next.revision, label(link) + " " + mode)
      continue
    }

    const patch = available && row?.state !== "granted"
      ? { ...(yield* pin(provider, link)), mode }
      : { state: "pending" as const, publisher: null, contract: null, mode, revokedAt: null }

    if (row) yield* bump(row, patch)
    else yield* tx.insert(appLinks).values({ caller: next.id, ...link, ...patch })

    if (patch.state === "granted") yield* record(next, "link.grant", next.revision, label(link))
  }

  if (!confirmations.length) return

  const requests = yield* tx.select({ link: appLinks, caller: installations }).from(appLinks)
    .innerJoin(installations, eq(installations.id, appLinks.caller))
    .where(and(
      inArray(appLinks.id, [...confirmations]),
      eq(appLinks.provider, next.slug),
      eq(appLinks.state, "pending")
    )).for("update", { of: appLinks })

  for (const { link, caller } of requests) {
    if (!offers(next.release.manifest, link)) continue

    yield* bump(link, yield* pin(next, link))
    yield* record(caller, "link.grant", caller.revision, label(link))
  }
})

/**
 * Deletes every link an uninstalled caller holds and records each one still in force as revoked. A provider's
 * uninstall keeps the links to it, which then resolve to `unavailable`.
 * @internal
 */
export const forget = Effect.fn("Links.forget")(function*(caller: Installation) {
  const tx = yield* CurrentTransaction

  const removed = yield* tx.delete(appLinks).where(eq(appLinks.caller, caller.id)).returning()

  for (const row of removed) {
    if (row.state === "granted") yield* record(caller, "link.revoke", caller.revision, label(row))
  }
})

/**
 * One link as Console lists it for either side.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface View {
  readonly id: string
  readonly caller: { readonly id: InstallationId; readonly slug: string; readonly name: string }
  readonly provider: { readonly slug: string; readonly name: string; readonly installed: boolean }
  readonly kind: AppLink["kind"]
  readonly name: string
  readonly version: number
  readonly mode: AppLink["mode"]
  readonly status: Status
  readonly revision: number
  readonly purpose: string
  readonly grantedAt: number | null
  readonly revokedAt: number | null
  readonly title?: string
  readonly risk?: Provided["risk"]
  readonly approval?: "always"
}

const views = Effect.fnUntraced(function*(rows: ReadonlyArray<{ link: AppLink; caller: Installation }>) {
  const tx = yield* CurrentTransaction

  const found = yield* providers([...new Set(rows.map(({ link }) => link.provider))])
  const apps = [...new Set([...rows.map(({ caller }) => caller.id), ...[...found.values()].map((row) => row.id)])]
  const stopped = new Set(
    apps.length
      ? (yield* tx.select({ app: blockedCapabilities.app }).from(blockedCapabilities).where(and(
        eq(blockedCapabilities.capability, "apps"),
        inArray(blockedCapabilities.app, apps)
      ))).map((row) => row.app)
      : []
  )

  return rows.map(({ link, caller }): View => {
    const provider = found.get(link.provider)
    const operation = installed(provider) ? provided(provider.release.manifest, link) : undefined
    const refused = stopped.has(caller.id) || (provider !== undefined && stopped.has(provider.id)) ||
      !caller.grants.includes(capabilities[link.kind])
    const status: Status = link.state !== "granted"
      ? link.state
      : refused
      ? "blocked"
      : matches(link, provider) && provider && running(provider)
      ? "granted"
      : "unavailable"

    return {
      id: link.id,
      caller: { id: caller.id, slug: caller.slug, name: displayName(caller) },
      provider: {
        slug: link.provider,
        name: installed(provider) ? displayName(provider) : link.provider,
        installed: installed(provider)
      },
      kind: link.kind,
      name: link.name,
      version: link.version,
      mode: link.mode,
      status,
      revision: link.revision,
      purpose: caller.release.manifest.uses?.find((use) => use.app === link.provider)?.purpose ?? "",
      grantedAt: link.grantedAt,
      revokedAt: link.revokedAt,
      ...operation && {
        title: operation.title,
        risk: operation.risk,
        ...operation.approval && { approval: operation.approval }
      }
    }
  })
})

const owner = Effect.fnUntraced(function*() {
  const actor = yield* CurrentActor
  if (actor?.kind !== "owner") return yield* new Forbidden()

  return actor
})

const listed = Effect.fnUntraced(function*(where: SQL | undefined) {
  const tx = yield* CurrentTransaction
  yield* owner()

  const rows = yield* tx.select({ link: appLinks, caller: installations }).from(appLinks)
    .innerJoin(installations, eq(installations.id, appLinks.caller))
    .where(where)
    .orderBy(asc(appLinks.provider), asc(installations.slug), asc(appLinks.kind), asc(appLinks.name))

  return yield* views(rows)
})

/**
 * Lists the links one installation holds as a caller, for the owner. Fails with `Forbidden` for anyone else.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const forCaller = Effect.fn("Links.forCaller")(function*(caller: InstallationId) {
  return yield* listed(eq(appLinks.caller, caller))
})

/**
 * Lists the links other installations hold to one provider, by its manifest id, for the owner. Fails with
 * `Forbidden` for anyone else.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const forProvider = Effect.fn("Links.forProvider")(function*(provider: string) {
  return yield* listed(eq(appLinks.provider, provider))
})

// The link, locked for the change, if it belongs to the installation on either side.
const owned = Effect.fnUntraced(function*(installation: InstallationId, id: string, revision: number) {
  const tx = yield* CurrentTransaction

  const [self] = yield* tx.select({ slug: installations.slug }).from(installations).where(
    eq(installations.id, installation)
  )
  if (!self || !Schema.is(Uuid)(id)) return yield* new Conflict()

  const [found] = yield* tx.select({ link: appLinks, caller: installations }).from(appLinks)
    .innerJoin(installations, eq(installations.id, appLinks.caller))
    .where(and(
      eq(appLinks.id, id),
      or(eq(appLinks.caller, installation), eq(appLinks.provider, self.slug))
    )).for("update", { of: appLinks })
  if (!found || found.link.revision !== revision) return yield* new Conflict()

  return found
})

const shown = Effect.fnUntraced(function*(link: AppLink, caller: Installation) {
  const [view] = yield* views([{ link, caller }])
  if (!view) return yield* new Conflict()

  return view
})

/**
 * Revokes a link at the revision the owner saw, from either side's app page. Narrowing access needs no fresh sign-in.
 * The revision grows, so a call checked against the old revision fails its next check. Fails with `Conflict` on a
 * stale revision or a link that is already revoked.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revoke = Effect.fn("Links.revoke")(function*(
  installation: InstallationId,
  id: string,
  revision: number
) {
  const { now } = yield* RequestContext
  yield* owner()

  const { link, caller } = yield* owned(installation, id, revision)
  if (link.state === "revoked") return yield* new Conflict()

  const next = yield* bump(link, { state: "revoked", revokedAt: now })
  yield* record(caller, "link.revoke", caller.revision, label(link))

  return yield* shown(next, caller)
})

/**
 * Switches a link to an operation between running each call at once and asking the owner every time, and an event
 * subscription between delivering and paused. Switching to `allow` widens access, so it needs a fresh sign-in. Every
 * switch bumps the revision, so a delivery queued before a pause is refused when a worker claims it. Fails with
 * `Invalid` for a mode the link's kind does not have, and with `Conflict` on a stale revision, a revoked link or an
 * unchanged mode.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const setMode = Effect.fn("Links.setMode")(function*(
  installation: InstallationId,
  id: string,
  mode: AppLink["mode"],
  revision: number
) {
  const actor = yield* owner()
  if (mode === "allow" && !actor.fresh) return yield* new FreshSignInRequired()

  const { link, caller } = yield* owned(installation, id, revision)
  const modes: ReadonlyArray<AppLink["mode"]> = link.kind === "operation"
    ? ["allow", "ask"]
    : link.kind === "events"
    ? ["allow", "paused"]
    : []
  if (!modes.includes(mode)) return yield* new Invalid({ field: "mode" })
  if (link.state === "revoked" || link.mode === mode) return yield* new Conflict()

  const next = yield* bump(link, { mode })
  yield* record(caller, "link.mode", caller.revision, label(link) + " " + mode)

  return yield* shown(next, caller)
})

/**
 * Grants a pending link once its provider is installed and offers it, pinning the provider's publisher and contract.
 * Needs a fresh sign-in. Fails with `Conflict` on a stale revision, a link that is not pending, or a provider that is
 * missing or does not offer the link.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const confirm = Effect.fn("Links.confirm")(function*(
  installation: InstallationId,
  id: string,
  revision: number
) {
  const actor = yield* owner()
  if (!actor.fresh) return yield* new FreshSignInRequired()

  const { link, caller } = yield* owned(installation, id, revision)
  const provider = (yield* providers([link.provider])).get(link.provider)
  if (link.state !== "pending" || !installed(provider) || !offers(provider.release.manifest, link)) {
    return yield* new Conflict()
  }

  const next = yield* bump(link, yield* pin(provider, link))
  yield* record(caller, "link.grant", caller.revision, label(link))

  return yield* shown(next, caller)
})

/**
 * The grant a caller holds for one use right now, with the running provider installation and, for an operation, the
 * version it provides. `undefined` when the link is not granted, the provider is not running, comes from another
 * publisher or changed the contract, or the `apps` kill switch blocks either app. Locks the link `FOR SHARE`, so a
 * revocation waits for the transaction that checked it.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const current = Effect.fn("Links.current")(function*(caller: InstallationId, use: Target) {
  const tx = yield* CurrentTransaction

  const [link] = yield* tx.select().from(appLinks).where(and(
    eq(appLinks.caller, caller),
    eq(appLinks.provider, use.provider),
    eq(appLinks.kind, use.kind),
    eq(appLinks.name, use.name),
    eq(appLinks.version, use.version),
    eq(appLinks.state, "granted")
  )).for("share")
  if (!link) return undefined

  const provider = (yield* providers([use.provider])).get(use.provider)
  if (!provider || !running(provider) || !matches(link, provider)) return undefined
  if (yield* blocked(tx, "apps", [caller, provider.id])) return undefined

  return { link, provider, operation: provided(provider.release.manifest, link) }
})

/**
 * The other running installation when files may move between it and `installation`, which `sends` or `receives` them.
 * That takes a granted `files` link from the recipient to the sender's manifest id that still matches the sender's
 * publisher and offer, so a search, reference or operation link never lets a file through, and a link carries files
 * one way only. `undefined` when there is none, or when the `apps` kill switch blocks either app. Locks the link
 * `FOR SHARE`, as `current` does.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const filePeer = Effect.fn("Links.filePeer")(function*(
  installation: Installation,
  other: { readonly id: InstallationId } | { readonly slug: string },
  role: "sends" | "receives"
) {
  const tx = yield* CurrentTransaction

  const [found] = yield* tx.select().from(installations).where(
    "id" in other ? eq(installations.id, other.id) : eq(installations.slug, other.slug)
  )
  if (!found || found.id === installation.id || !running(found) || !running(installation)) return undefined

  const [sender, recipient] = role === "sends" ? [installation, found] : [found, installation]
  const [link] = yield* tx.select().from(appLinks).where(and(
    eq(appLinks.caller, recipient.id),
    eq(appLinks.provider, sender.slug),
    eq(appLinks.kind, "files"),
    eq(appLinks.state, "granted")
  )).for("share")
  if (!link || !matches(link, sender)) return undefined
  if (yield* blocked(tx, "apps", [installation.id, found.id])) return undefined

  return found
})
