/**
 * User token verification and account or zone discovery for Cloudflare.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { type Credential, type Operation, ProviderError } from "../Contract.ts"
import { send } from "../Transport.ts"
import { accounts } from "./Accounts.ts"
import { origin, resource } from "./Adapter.ts"
import { zones } from "./Zones.ts"

export { origin } from "./Adapter.ts"

/**
 * A reconnect must return the same provider account.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const identity = "account"

/**
 * Account access and zone access require independent grants.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const kinds = ["zone", "cloudflareAccount"] as const

/**
 * Cloudflare API v4 operations.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations: ReadonlyArray<Operation> = [...accounts, ...zones]

/**
 * Pin a user token by its token ID. A different token requires a new connection.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = Effect.fn("Cloudflare.identify")(function*(credential: Credential) {
  if (credential.oauth) {
    const { result } = yield* send("cloudflare", credential, origin, { path: "/client/v4/user" })
    if (!Schema.is(Schema.JsonObject)(result) || !Schema.is(resource)(result.id)) {
      return yield* new ProviderError({ reason: "Rejected" })
    }
    return { subject: result.id, label: "Cloudflare " + result.id.slice(-8) }
  }
  const { result } = yield* send("cloudflare", credential, origin, { path: "/client/v4/user/tokens/verify" })

  if (!Schema.is(Schema.JsonObject)(result) || !Schema.is(resource)(result.id)) {
    return yield* new ProviderError({ reason: "Rejected" })
  }

  if (result.status !== "active") return yield* new ProviderError({ reason: "Unauthorized" })

  return { subject: result.id, label: "Token " + result.id.slice(-8) }
})

const resources = Schema.Array(Schema.Struct({ id: resource, name: Schema.NonEmptyString }))

/**
 * Enumerate visible zones or accounts without sharing ownership and billing metadata.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fn("Cloudflare.discover")(function*(credential: Credential, kind: string, cursor = "1") {
  if ((kind !== "zone" && kind !== "cloudflareAccount") || !/^[1-9]\d{0,8}$/.test(cursor)) {
    return yield* new ProviderError({ reason: "Invalid" })
  }

  const { result, result_info } = yield* send("cloudflare", credential, origin, {
    path: kind === "zone" ? "/client/v4/zones" : "/client/v4/accounts",
    query: { page: cursor, per_page: 50 }
  })

  if (!Schema.is(resources)(result)) return yield* new ProviderError({ reason: "Rejected" })

  const targets = result.map(({ id, name }) => ({ id, label: name, kind }))

  const more = Schema.is(Schema.JsonObject)(result_info) && typeof result_info.total_pages === "number"
    ? Number(cursor) < result_info.total_pages
    : targets.length === 50

  return { targets, next: more ? String(Number(cursor) + 1) : null }
})

/**
 * Rejects malformed zone or account identifiers before request construction.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const validTarget = Schema.is(resource)
