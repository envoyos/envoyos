/**
 * App-scoped browser sessions and single-use authorization exchanges.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction } from "@envoyos/database/Database"
import { Conflict, Unauthorized } from "@envoyos/sdk/Errors"
import { GuestId, OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, isNull, lte } from "drizzle-orm"
import { Effect } from "effect"

import { guestActive } from "./access/Invitations.ts"
import { type Actor, audit, CurrentActor, RequestContext } from "./Contract.ts"
import { families, flows, sessions } from "./Schema.ts"

/**
 * Host-only cookie name for the authentication session.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const familyCookie = "__Host-workspace"

/**
 * Returns the host-only cookie name for one application.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const appCookie = (app: string) => "__Host-" + app

/**
 * How long after a sign-in the actor counts as fresh, in milliseconds.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const freshWindow = 300_000

/**
 * Derives the CSRF proof for a specific session token and app.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const proof = (token: string, app: string) => sha256Base64Url("csrf:" + app + ":" + token)

type Family = typeof families.$inferSelect

/**
 * Replaces the previous session family and returns the new plaintext token.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const login = Effect.fn("Sessions.login")(function*(actor: Actor, previous: string | undefined) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const token = opaqueToken()
  if (previous) yield* tx.delete(families).where(eq(families.digest, sha256Base64Url(previous)))
  yield* tx.delete(families).where(lte(families.expires, now))
  yield* tx.insert(families).values({
    digest: sha256Base64Url(token),
    subject: actor.id,
    kind: actor.kind,
    verified: now,
    expires: now + 86400000 * 7
  })
  yield* audit("login", actor.id).pipe(Effect.provideService(CurrentActor, actor))
  return token
})

/**
 * Resolves a live session, when it was last verified and when it expires, in Unix milliseconds. Supply both app and host for an application token. The read takes
 * no row lock: a request that races a revocation finishes as if it came a moment earlier, and later inserts that
 * reference the deleted family fail on its foreign key.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const resolve = Effect.fnUntraced(function*(token: string | undefined, app?: string, host?: string) {
  const transaction = yield* CurrentTransaction
  const { now } = yield* RequestContext

  if (!token || ((app === undefined) !== (host === undefined))) return undefined
  if (app !== undefined && (!app || !host)) return undefined
  const tx = transaction
  let family: Family | undefined
  let workspaceGrant: string | undefined
  if (app && host) {
    const [row] = yield* tx.select({ family: families, workspaceGrant: sessions.workspaceGrant }).from(sessions)
      .innerJoin(
        families,
        eq(sessions.family, families.id)
      ).where(and(
        eq(sessions.digest, sha256Base64Url(token)),
        eq(sessions.host, host),
        eq(sessions.app, app),
        gt(families.expires, now)
      ))
    family = row?.family
    workspaceGrant = row?.workspaceGrant ?? undefined
  } else {
    const [row] = yield* tx.select().from(families).where(
      and(eq(families.digest, sha256Base64Url(token)), gt(families.expires, now))
    )
    family = row
  }
  if (!family || (family.kind === "guest" && !(yield* guestActive(GuestId.make(family.subject))))) return undefined

  const fresh = family.verified + freshWindow > now
  const actor: Actor = family.kind === "owner"
    ? { kind: "owner", id: OwnerId.make(family.subject), fresh }
    : { kind: "guest", id: GuestId.make(family.subject), fresh }
  return {
    id: family.id,
    ...(workspaceGrant ? { workspaceGrant } : {}),
    actor,
    verified: family.verified,
    expires: family.expires
  }
})

/**
 * Starts a callback-bound authorization request and returns its state and browser nonce.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const beginFlow = Effect.fn("Sessions.beginFlow")(
  function*(app: string, callback: string, challenge?: string) {
    const tx = yield* CurrentTransaction
    const { now } = yield* RequestContext

    const state = opaqueToken()
    const nonce = opaqueToken()
    const seed = opaqueToken()
    const verifier = sha256Base64Url(seed + nonce)
    yield* tx.delete(flows).where(lte(flows.expires, now))
    yield* tx.insert(flows).values({
      state: sha256Base64Url(state),
      app,
      callback,
      seed,
      challenge: challenge ?? sha256Base64Url(verifier),
      expires: now + 300000
    })
    return { state, nonce }
  }
)

/**
 * Binds an unused authorization request to a family and returns the callback URL with a one-minute code.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const issueCode = Effect.fn("Sessions.issueCode")(function*(state: string, family: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const code = opaqueToken()
  const [row] = yield* tx.update(flows).set({ family, code: sha256Base64Url(code), expires: now + 60000 })
    .where(and(
      eq(flows.state, sha256Base64Url(state)),
      gt(flows.expires, now),
      isNull(flows.code)
    )).returning()
  // The request expired or already has a code.
  if (!row) return yield* new Conflict()
  return { app: row.app, callback: row.callback, location: row.callback + "?code=" + code + "&state=" + state }
})

/**
 * Consumes a code and verifies the browser nonce before issuing a host-bound app session.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const exchange = Effect.fn("Sessions.exchange")(
  function*(app: string, host: string, callback: string, state: string, code: string, nonce: string) {
    const tx = yield* CurrentTransaction
    const { now } = yield* RequestContext

    const [row] = yield* tx.delete(flows).where(
      and(
        eq(flows.app, app),
        eq(flows.callback, callback),
        eq(flows.state, sha256Base64Url(state)),
        eq(flows.code, sha256Base64Url(code)),
        gt(flows.expires, now)
      )
    ).returning()
    if (!row?.family) return yield* new Unauthorized()

    // Installed backends retain their own PKCE verifier. First-party flows split it across the DB and browser.
    const verifier = app.startsWith("installed:") ? nonce : sha256Base64Url(row.seed + nonce)
    if (row.challenge !== sha256Base64Url(verifier)) return yield* new Unauthorized()
    const token = opaqueToken()
    yield* tx.insert(sessions).values({ digest: sha256Base64Url(token), family: row.family, host, app })
    const session = yield* resolve(token, app, host)
    if (!session) return yield* new Unauthorized()
    return { token, actor: session.actor }
  }
)
