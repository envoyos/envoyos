/**
 * Single-use browser consent and atomic public-client token exchange.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { blocked } from "@envoyos/database/Capabilities"
import { Database, type Transaction } from "@envoyos/database/Database"
import { reject } from "@envoyos/integrations/Authority"
import { and, eq, gt, lte } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { installedScopesCurrent } from "./Access.ts"
import { clients, refreshTokens, requests, sessions } from "./Schema.ts"

/** @internal */
export const accessLifetime = 900

/** @internal */
export const idleLifetime = 90 * 86400000

/**
 * Stores a pending consent request. Returns nothing while the client already holds ten unexpired requests.
 * @internal
 */
export const begin = Effect.fn("Mcp.begin")(function*(input: Omit<typeof requests.$inferInsert, "digest" | "expires">) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const request = opaqueToken()

  yield* db.delete(requests).where(lte(requests.expires, now))

  // A soft cap: concurrent requests may pass the count together, and admission bounds how many arrive.
  if ((yield* db.$count(requests, eq(requests.clientId, input.clientId))) >= 10) return

  yield* db.insert(requests).values({ ...input, digest: sha256Base64Url(request), expires: now + 600000 })

  return request
})

/** @internal */
export const pending = Effect.fn("Mcp.pending")(
  function*(tx: Transaction, audience: string, request: string, consume: boolean) {
    const where = and(
      eq(requests.digest, sha256Base64Url(request)),
      eq(requests.audience, audience),
      gt(requests.expires, yield* Clock.currentTimeMillis)
    )
    const [row] = consume
      ? yield* tx.delete(requests).where(where).returning()
      : yield* tx.select().from(requests).where(where)
    if (!row) return yield* reject("Missing")
    return row
  }
)

/** @internal */
export function callback(row: typeof requests.$inferSelect, code?: string) {
  const url = new URL(row.redirect)
  if (code) url.searchParams.set("code", code)
  else url.searchParams.set("error", "access_denied")
  if (row.state !== null) url.searchParams.set("state", row.state)
  url.searchParams.set("iss", new URL(row.audience).origin)
  return { redirect: url.href }
}

/** @internal */
export const exchange = Effect.fn("Mcp.exchange")(function*(audience: string, params: URLSearchParams) {
  const db = yield* Database
  const renew = params.get("grant_type") === "refresh_token"
  const secret = params.get(renew ? "refresh_token" : "code")
  if (
    !secret || !/^[\w-]{43}$/.test(secret) || params.get("resource") !== audience ||
    (!renew && params.get("grant_type") !== "authorization_code")
  ) return
  const digest = sha256Base64Url(secret)
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [previous] = renew
      ? yield* tx.select().from(refreshTokens).where(eq(refreshTokens.digest, digest)).for("update")
      : []
    if (renew && !previous) return
    const [grant] = yield* tx.select().from(clients).where(
      previous ? eq(clients.id, previous.client) : eq(clients.code, digest)
    ).for("update")
    const now = yield* Clock.currentTimeMillis
    if (
      !grant || grant.revoked || grant.expires <= now || grant.audience !== audience ||
      grant.clientId !== params.get("client_id")
    ) return
    const match = eq(clients.id, grant.id)
    // RFC 6749 section 4.1.2: a reused code revokes the tokens issued from it.
    if (previous?.spent || (!renew && grant.codeSpent)) {
      // Commit revocation even though the exchange fails.
      yield* tx.update(clients).set({ revoked: true }).where(match)
      yield* tx.update(sessions).set({ closed: true }).where(eq(sessions.client, grant.id))
      return
    }
    if (!renew) {
      const verifier = params.get("code_verifier")
      if (
        !verifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || sha256Base64Url(verifier) !== grant.challenge ||
        grant.redirect !== params.get("redirect_uri")
      ) return
    }
    if (!(yield* installedScopesCurrent(tx, grant.scopes))) return
    if (yield* blocked(tx, "mcp", grant.scopes.map((s) => s.app))) return
    if (previous) yield* tx.update(refreshTokens).set({ spent: true }).where(eq(refreshTokens.digest, digest))
    const access = opaqueToken()
    const refresh = grant.ongoing ? opaqueToken() : undefined
    const accessExpires = now + accessLifetime * 1000
    if (refresh) yield* tx.insert(refreshTokens).values({ client: grant.id, digest: sha256Base64Url(refresh) })
    yield* tx.update(clients).set({
      codeSpent: true,
      digest: sha256Base64Url(access),
      accessExpires,
      expires: refresh ? now + idleLifetime : accessExpires
    }).where(match)
    return {
      access_token: access,
      token_type: "Bearer",
      expires_in: accessLifetime,
      ...refresh && { refresh_token: refresh }
    }
  }))
})
