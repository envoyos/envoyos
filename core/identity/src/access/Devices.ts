/**
 * Pairing, rotation and scope enforcement for delegated clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction } from "@envoyos/database/Database"
import { DeviceTarget, Pair, PairingCode, Poll } from "@envoyos/protocol/IdentityDevices"
import { Forbidden, FreshSignInRequired, Invalid, Missing, RateLimited, Unauthorized } from "@envoyos/sdk/Errors"
import { DeviceId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, gt, isNotNull, isNull, lt } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomBytes, randomUUID } from "node:crypto"

import { audit, CurrentActor, type InstalledApp, RequestContext } from "../Contract.ts"
import { devices } from "./Schema.ts"

const details = {
  id: devices.id,
  app: devices.app,
  label: devices.label,
  kind: devices.kind,
  actions: devices.actions,
  resource: devices.resource,
  installation: devices.installation,
  scopes: devices.scopes,
  pairUntil: devices.pairUntil
}

// An installed app pairs clients only while it is active, declares device scopes and holds the `devices.pair` grant.
// `installed` lists the active installations, so an app the owner disabled or removed pairs nothing.
const pairingApp = (installed: ReadonlyArray<InstalledApp> | undefined, match: (app: InstalledApp) => boolean) => {
  const app = installed?.find(match)
  const declared = app?.release?.manifest.devices?.scopes
  if (!app || !declared || app.restoring || !app.grants.includes("devices.pair")) return undefined

  return { app, declared }
}

// The app behind a stored `app` request and the labels of the scopes it asks for, or `undefined` once the
// installation is gone or no longer declares every one of them.
const pairingTarget = (
  installed: ReadonlyArray<InstalledApp> | undefined,
  request: { readonly installation: string | null; readonly scopes: ReadonlyArray<string> }
) => {
  const target = pairingApp(installed, (app) => app.id === request.installation)
  if (!target) return undefined

  const scopes = request.scopes.map((name) => target.declared.find((scope) => scope.name === name))
  if (scopes.some((scope) => scope === undefined)) return undefined

  const { app } = target
  return {
    name: app.lockedName ?? app.name ?? app.release?.manifest.name ?? app.slug,
    scopes: scopes.filter((scope) => scope !== undefined)
  }
}

// A stored request still names a client Core admits: the system terminal, a configured app, or an installed app
// that still offers the scopes the client asked for.
const admitted = (
  request: {
    readonly kind: string
    readonly app: string
    readonly installation: string | null
    readonly scopes: ReadonlyArray<string>
  },
  context: { readonly apps: ReadonlyArray<string>; readonly installed?: ReadonlyArray<InstalledApp> | undefined }
) => {
  if (request.kind === "terminal") return true
  if (request.kind === "app") return pairingTarget(context.installed, request) !== undefined

  return context.apps.includes(request.app)
}

/**
 * Starts pairing a client and returns the code the owner approves and the secret the client polls with. A guest
 * cannot pair, and fails with `Forbidden`. An `app` client needs `RequestContext.installed`: it fails with `Invalid`
 * on `app` unless that app is active, declares device scopes and holds `devices.pair`, and on `scopes` when it asks
 * for a scope the app does not declare.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const pair = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { apps, now, installed } = yield* RequestContext

  if (actor?.kind === "guest") return yield* new Forbidden()
  if (!Schema.is(Pair)(input)) return yield* new Invalid()

  const target = input.kind === "app" ? pairingApp(installed, (app) => app.slug === input.app) : undefined
  if (input.kind === "app") {
    if (!target) return yield* new Invalid({ field: "app" })
    if (input.scopes.some((name) => !target.declared.some((scope) => scope.name === name))) {
      return yield* new Invalid({ field: "scopes" })
    }
  } else if (input.kind !== "terminal" && !apps.includes(input.app)) return yield* new Invalid({ field: "app" })

  const id = DeviceId.make(randomUUID())
  const code = randomBytes(8).toString("hex").toUpperCase().replace(/(.{4})(?=.)/g, "$1-")
  const poll = opaqueToken()
  const pairUntil = now + 600_000

  // A pairing whose window closed before the client collected a token never becomes a client, approved or not.
  yield* tx.delete(devices).where(and(isNull(devices.expires), lt(devices.pairUntil, now)))
  yield* tx.insert(devices).values({
    id,
    label: input.label,
    kind: input.kind,
    app: input.app,
    ...(input.kind === "app"
      ? { actions: [], resource: null, installation: target?.app.id ?? null, scopes: [...input.scopes] }
      : { actions: [...new Set(input.actions)], resource: input.resource ?? null }),
    pairUntil,
    codeDigest: sha256Base64Url(code),
    pollDigest: sha256Base64Url(poll),
    nextPoll: now
  })

  return { id, code, poll, pairUntil }
})

const collectionGrace = 120_000

/**
 * Returns `pending` until the owner approves, then issues the client's 30-day token once. Polls faster than every
 * 5 seconds fail with `RateLimited`. An unknown or expired pairing, or one polled more than 120 times, fails with
 * `Missing`.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const poll = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const context = yield* RequestContext
  const { now } = context

  if (!Schema.is(Poll)(input)) return yield* new Invalid()

  const [request] = yield* tx.select().from(devices).where(and(
    eq(devices.pollDigest, sha256Base64Url(input.poll)),
    eq(devices.revoked, false),
    gt(devices.pairUntil, now),
    lt(devices.polls, 120)
  )).for("update")

  if (!request || !admitted(request, context)) return yield* new Missing()

  const match = eq(devices.id, request.id)
  if (!request.owner) {
    if (request.nextPoll > now) {
      return yield* new RateLimited({ retryAfter: Math.max(1, Math.ceil((request.nextPoll - now) / 1000)) })
    }

    yield* tx.update(devices).set({ polls: request.polls + 1, nextPoll: now + 5_000 }).where(match)
    return { status: "pending" as const, id: request.id }
  }

  const token = opaqueToken()
  const expires = now + 30 * 86_400_000

  yield* tx.update(devices).set({ pollDigest: null, tokenDigest: sha256Base64Url(token), expires }).where(match)
  yield* audit("device.issue", request.id)

  return { status: "approved" as const, id: request.id, token, expires }
})

/**
 * Lists the owner's paired clients, newest pairing first. Fails with `Forbidden` for any other caller.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const listDevices = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()

  return {
    devices: yield* tx.select({
      ...details,
      expires: devices.expires,
      lastUse: devices.lastUse,
      revoked: devices.revoked
    }).from(devices).where(eq(devices.owner, actor.id)).orderBy(desc(devices.pairUntil))
  }
})

/**
 * Shows a pending pairing to the fresh owner and, with `approve`, binds it to them so the client's next poll
 * receives a token within the pairing window or two minutes after approval, whichever ends later. An installed app's
 * request carries the app's name and the labels of the scopes it asks for.
 * Fails with `Missing` for an unknown, expired or foreign code, and for an app that no longer offers those scopes.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reviewPairing = Effect.fnUntraced(function*(input: unknown, approve: boolean) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const context = yield* RequestContext
  const { now } = context

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(PairingCode)(input)) return yield* new Invalid()

  const [request] = yield* tx.select(details).from(devices).where(and(
    eq(devices.codeDigest, sha256Base64Url(input.code)),
    isNull(devices.owner),
    eq(devices.revoked, false),
    gt(devices.pairUntil, now),
    lt(devices.polls, 120)
  )).for("update")
  if (!request || !admitted(request, context)) return yield* new Missing()

  if (approve) {
    // The client polls every 5 seconds at most, so an approval near the deadline leaves it time to collect.
    yield* tx.update(devices).set({
      owner: actor.id,
      codeDigest: null,
      pairUntil: Math.max(request.pairUntil, now + collectionGrace)
    }).where(eq(devices.id, request.id))
    yield* audit("device.approve", request.id)
  }

  const application = request.kind === "app" ? pairingTarget(context.installed, request) : undefined
  return application ? { ...request, application } : request
})

/**
 * Checks a token one of `app`'s paired clients presented, for that app's backend. Answers the device, its owner, the
 * scopes it holds that the app still declares, and the token's expiry in Unix milliseconds. Fails with `Forbidden`
 * when the app declares no device scopes or lacks the `devices.pair` grant, and with `Unauthorized` for a token that is
 * unknown, revoked, expired, not yet approved or bound to another installation.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const verifyDevice = Effect.fnUntraced(function*(app: InstalledApp, token: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const target = pairingApp([app], () => true)
  if (!target) return yield* new Forbidden()

  const [device] = yield* tx.select({
    id: devices.id,
    owner: devices.owner,
    scopes: devices.scopes,
    expires: devices.expires,
    lastUse: devices.lastUse
  }).from(devices).where(and(
    eq(devices.tokenDigest, sha256Base64Url(token)),
    eq(devices.kind, "app"),
    eq(devices.installation, app.id),
    eq(devices.revoked, false),
    gt(devices.expires, now)
  ))
  if (!device?.owner || device.expires === null) return yield* new Unauthorized()

  if (device.lastUse === null || now - device.lastUse >= 60_000) {
    yield* tx.update(devices).set({ lastUse: now }).where(eq(devices.id, device.id))
  }

  return {
    device: device.id,
    owner: device.owner,
    scopes: device.scopes.filter((name) => target.declared.some((scope) => scope.name === name)),
    expires: device.expires
  }
})

/**
 * Replaces an active client's token and returns it once. Fails with `Missing` for an unknown, revoked or expired
 * client.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const rotateDevice = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(DeviceTarget)(input)) return yield* new Invalid()

  const token = opaqueToken()
  const [row] = yield* tx.update(devices).set({ tokenDigest: sha256Base64Url(token) })
    .where(and(
      eq(devices.owner, actor.id),
      eq(devices.id, input.id),
      eq(devices.revoked, false),
      isNotNull(devices.tokenDigest),
      gt(devices.expires, now)
    ))
    .returning({ id: devices.id, expires: devices.expires })
  if (!row) return yield* new Missing()

  yield* audit("device.rotate", input.id)
  return { ...row, token }
})

/**
 * Revokes a client. Revoking a client twice succeeds. Fails with `Missing` for a client the owner never paired.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeDevice = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(DeviceTarget)(input)) return yield* new Invalid()

  const owned = and(eq(devices.owner, actor.id), eq(devices.id, input.id))
  const [row] = yield* tx.update(devices).set({ revoked: true, tokenDigest: null, pollDigest: null })
    .where(and(owned, eq(devices.revoked, false))).returning({ id: devices.id })

  if (!row) {
    const [revoked] = yield* tx.select({ id: devices.id }).from(devices).where(
      and(owned, eq(devices.revoked, true))
    )

    if (!revoked) return yield* new Missing()
    return revoked
  }

  yield* audit("device.revoke", input.id)

  return row
})

/**
 * Handles pairing, token rotation and revocation for clients acting under delegated authority, by operation name.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const deviceAccess = Effect.fnUntraced(function*(operation: string, input: unknown) {
  switch (operation) {
    case "pair":
      return yield* pair(input)
    case "poll":
      return yield* poll(input)
    case "devices":
      return yield* listDevices()
    case "inspect":
    case "approve":
      return yield* reviewPairing(input, operation === "approve")
    case "rotate":
      return yield* rotateDevice(input)
    case "revoke":
      return yield* revokeDevice(input)
    default:
      return yield* new Invalid({ field: "operation" })
  }
})
