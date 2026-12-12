/**
 * App-scoped browser sessions and single-use authorization exchanges.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { and, eq, gt, isNull, lte } from "drizzle-orm"
import { Effect } from "effect"

import { guestActive } from "./access/Invitations.ts"
import { type Actor, audit, type Call, denied, digest, secret } from "./Contract.ts"
import { families, flows, sessions } from "./Schema.ts"

/**
 * Host-only cookie name for the authentication session.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const familyCookie = "__Host-envoyos"

/**
 * Returns the host-only cookie name for one application.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const appCookie = (app: string) => "__Host-envoyos-" + app

/**
 * Derives the CSRF proof for a specific session token and app.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const proof = (token: string, app: string) => digest("csrf:" + app + ":" + token)

type Family = typeof families.$inferSelect

/**
 * Replaces the previous session family and returns the new plaintext token.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const login = Effect.fn("Sessions.login")(function*(call: Call, actor: Actor, previous: string | undefined) {
  const token = secret()
  if (previous) yield* call.tx.delete(families).where(eq(families.digest, digest(previous)))
  yield* call.tx.delete(families).where(lte(families.expires, call.now))
  yield* call.tx.insert(families).values({
    digest: digest(token),
    subject: actor.id,
    kind: actor.kind,
    verified: call.now,
    expires: call.now + 86400000 * 7
  })
  yield* audit({ ...call, actor }, "login", actor.id)
  return token
})

/**
 * Resolves a live session and its verification age. Supply both app and host for an application token.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const resolve = Effect.fnUntraced(function*(call: Call, token: string | undefined, app?: string, host?: string) {
  if (!token) return undefined
  const tx = call.tx
  let family: Family | undefined
  if (app && host) {
    const [row] = yield* tx.select({ family: families }).from(sessions).innerJoin(
      families,
      eq(sessions.family, families.id)
    ).where(and(
      eq(sessions.digest, digest(token)),
      eq(sessions.host, host),
      eq(sessions.app, app),
      gt(families.expires, call.now)
    )).for("share")
    family = row?.family
  } else {
    const [row] = yield* tx.select().from(families).where(
      and(eq(families.digest, digest(token)), gt(families.expires, call.now))
    ).for("share")
    family = row
  }
  if (!family || (family.kind === "guest" && !(yield* guestActive(call, family.subject)))) return undefined
  return { id: family.id, actor: { kind: family.kind, id: family.subject, fresh: family.verified + 300000 > call.now } }
})

/**
 * Starts a callback-bound authorization request and returns its state and browser nonce.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const beginFlow = Effect.fn("Sessions.begin")(function*(call: Call, app: string, callback: string) {
  const state = secret()
  const nonce = secret()
  const seed = secret()
  const verifier = digest(seed + nonce)
  yield* call.tx.delete(flows).where(lte(flows.expires, call.now))
  yield* call.tx.insert(flows).values({
    state: digest(state),
    app,
    callback,
    seed,
    challenge: digest(verifier),
    expires: call.now + 300000
  })
  return { state, nonce }
})

/**
 * Binds an unused authorization request to a family and returns the callback URL with a one-minute code.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const issueCode = Effect.fn("Sessions.authorize")(function*(call: Call, state: string, family: string) {
  const code = secret()
  const [row] = yield* call.tx.update(flows).set({ family, code: digest(code), expires: call.now + 60000 }).where(and(
    eq(flows.state, digest(state)),
    gt(flows.expires, call.now),
    isNull(flows.code)
  )).returning()
  if (!row) return yield* denied
  return row.callback + "?code=" + code + "&state=" + state
})

/**
 * Consumes a code and verifies the browser nonce before issuing a host-bound app session.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const exchange = Effect.fn("Sessions.exchange")(
  function*(call: Call, app: string, host: string, callback: string, state: string, code: string, nonce: string) {
    const [row] = yield* call.tx.delete(flows).where(
      and(
        eq(flows.app, app),
        eq(flows.callback, callback),
        eq(flows.state, digest(state)),
        eq(flows.code, digest(code)),
        gt(flows.expires, call.now)
      )
    ).returning()
    if (!row?.family || row.challenge !== digest(digest(row.seed + nonce))) return yield* denied
    const token = secret()
    yield* call.tx.insert(sessions).values({ digest: digest(token), family: row.family, host, app })
    const session = yield* resolve(call, token, app, host)
    if (!session) return yield* denied
    return { token, actor: session.actor }
  }
)
