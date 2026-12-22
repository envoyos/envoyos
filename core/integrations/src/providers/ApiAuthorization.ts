/**
 * Authorize a selected set of routes using a one-time state and issuer-bound callback.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import type { ApiSignIn } from "@envoyos/protocol/OpenApiOAuth"
import { selectRoutes } from "@envoyos/protocol/OpenApiRoutes"
import { and, eq, gt, lt } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { fresh, type Principal, reject } from "../Authority.ts"
import { authorizations, connections } from "../Schema.ts"
import { exchange, load, resolveClient } from "./ApiClients.ts"

type Consent = typeof ApiSignIn.Type
type Pending = NonNullable<typeof authorizations.$inferSelect.imported>

const begin = Effect.fnUntraced(
  function*(
    principal: Principal,
    client: Effect.Success<ReturnType<typeof load>>,
    label: string,
    imported: Pending,
    previous?: { id: string; revision: number }
  ) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const state = opaqueToken()
    const verifier = opaqueToken()
    const { callback, authorization, resource } = client.config
    const url = new URL(authorization)
    const fields = {
      client_id: client.id,
      redirect_uri: callback,
      response_type: "code",
      state,
      code_challenge: sha256Base64Url(verifier),
      code_challenge_method: "S256",
      ...imported.scopes.length && { scope: imported.scopes.join(" ") },
      ...resource && { resource }
    }

    for (const [key, value] of Object.entries(fields)) url.searchParams.set(key, value)

    yield* db.delete(authorizations).where(lt(authorizations.expires, now))
    yield* db.insert(authorizations).values({
      state: sha256Base64Url(state),
      verifier,
      owner: principal.owner,
      callback,
      label,
      imported,
      reconnect: previous?.id,
      revision: previous?.revision,
      expires: now + 300000
    })

    return { url: url.href }
  }
)

/**
 * Starts OAuth sign-in for an imported API and returns the provider's authorization URL. A reconnect reuses the
 * connection's stored client, routes and scopes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const start = Effect.fn("OpenApi.signIn")(
  function*(principal: Principal, api: string, args: Consent) {
    yield* fresh(principal)
    const db = yield* Database

    if ("reconnect" in args) {
      const [row] = yield* db.select().from(connections).where(
        and(eq(connections.id, args.reconnect), eq(connections.owner, principal.owner))
      )

      if (!row?.oauthClient || !row.routes) return yield* reject("Missing")

      const client = yield* load(principal, row.oauthClient)

      if (!client.config.callback.startsWith(api + "/integrations/openapi/")) return yield* reject("Conflict")

      return yield* begin(principal, client, row.label, {
        client: row.oauthClient,
        routes: row.routes,
        scopes: row.scopes
      }, row)
    }

    const source = args.source
    const { routes, origin } = yield* Effect.fromResult(selectRoutes(source, true)).pipe(
      Effect.mapError(() => reject("Invalid"))
    )
    const scopes = [...new Set(args.scopes)]

    if (origin !== args.discovery.origin || routes.some((r) => r.oauth?.required.some((s) => !scopes.includes(s)))) {
      return yield* reject("Invalid")
    }

    const { client, id } = yield* resolveClient(principal, api, args)

    return yield* begin(principal, client, source.label, { client: id, routes, scopes })
  }
)

/**
 * Consumes the one-use state and exchanges the code. The stored flow names the owner, so the callback needs no
 * session: the owner verified recently when the flow started, and the state expires after five minutes.
 *
 * @internal
 */
export const finish = Effect.fn("OpenApi.callback")(
  function*(scope: Pick<Principal, "apps" | "trace">, callback: string, state: string, code?: string, issuer?: string) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const [flow] = yield* db.delete(authorizations).where(
      and(
        eq(authorizations.state, sha256Base64Url(state)),
        eq(authorizations.callback, callback),
        gt(authorizations.expires, now)
      )
    ).returning()

    if (!flow?.imported || !code) return yield* reject("Denied")

    const principal = { ...scope, owner: flow.owner, fresh: true }
    const { client: id, routes, scopes } = flow.imported
    const client = yield* load(principal, id)

    // RFC 9207: an issuer that promises `iss` must send it, or the response may come from another issuer.
    if (
      client.config.callback !== callback || issuer !== undefined && issuer !== client.config.issuer ||
      issuer === undefined && client.config.issuerParameter
    ) {
      return yield* reject("Denied")
    }

    const token = yield* exchange(client, {
      grant_type: "authorization_code",
      code,
      redirect_uri: callback,
      code_verifier: flow.verifier
    })

    if (token.scopes && scopes.some((s) => !token.scopes?.includes(s))) return yield* reject("Reauthorize")

    return {
      principal,
      flow,
      account: {
        provider: "openapi" as const,
        origin: client.config.origin,
        oauthClient: id,
        routes,
        label: flow.label,
        expires: token.expires,
        scopes,
        token: { access: token.access, ...token.refresh && { refresh: token.refresh } }
      }
    }
  }
)
