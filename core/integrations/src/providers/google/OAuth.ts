/**
 * Google web authorization with a one-use session-bound verifier and fixed provider endpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import type { authorize } from "@envoyos/protocol/Integrations"
import { and, eq, gt, lt } from "drizzle-orm"
import { ByteSize, Clock, Config, Effect, Option, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpIncomingMessage } from "effect/http"

import { fresh, type Principal, reject } from "../../Authority.ts"
import { authorizations, connections } from "../../Schema.ts"
import { operations } from "../Operations.ts"

const clientId = Config.String("GOOGLE_CLIENT_ID")

const endpoints = Effect.gen(function*() {
  const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))
  const override = yield* Config.option(Config.String("PROVIDER_FIXTURE_ORIGIN"))

  if (fixtures && Option.isSome(override)) {
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(override.value)) return yield* reject("Invalid")

    return { consent: override.value + "/authorize", issuer: override.value }
  }

  return { consent: "https://accounts.google.com/o/oauth2/v2/auth", issuer: "https://oauth2.googleapis.com" }
})

const tokenResponse = Schema.Struct({
  access_token: Schema.NonEmptyString,
  refresh_token: Schema.optionalKey(Schema.NonEmptyString),
  expires_in: Schema.Int.check(Schema.isGreaterThan(0)),
  scope: Schema.optionalKey(Schema.String)
})

const post = Effect.fnUntraced(
  function*(path: string, fields: Record<string, string>) {
    const { issuer } = yield* endpoints
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* client.execute(
      HttpClientRequest.post(issuer + path).pipe(HttpClientRequest.bodyUrlParams(fields))
    )

    if (response.status !== 200) return yield* reject(response.status >= 500 ? "Unavailable" : "Reauthorize")
    if (path === "/revoke") return {}

    return yield* response.json
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(65536)),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  Effect.provide(FetchHttpClient.layer),
  Effect.timeout("10 seconds"),
  Effect.mapError((error) => error._tag === "IntegrationError" ? error : reject("Unavailable"))
)

const exchange = Effect.fnUntraced(function*(grant: Record<string, string>) {
  const client_id = yield* clientId
  const clientSecret = yield* Config.Redacted("GOOGLE_CLIENT_SECRET")
  const response = yield* post("/token", { ...grant, client_id, client_secret: Redacted.value(clientSecret) })

  const token = yield* Schema.decodeUnknownEffect(tokenResponse)(response).pipe(
    Effect.mapError(() => reject("Reauthorize"))
  )
  const now = yield* Clock.currentTimeMillis

  return {
    access: token.access_token,
    refresh: token.refresh_token,
    expires: now + token.expires_in * 1000,
    scopes: token.scope?.split(" ")
  }
})

/**
 * Requests only scopes selected by the owner and the identifiers required for discovery.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const start = Effect.fn("Google.authorize")(
  function*(principal: Principal, session: string, callback: string, request: typeof authorize.Type) {
    yield* fresh(principal)

    const db = yield* Database
    const scopes = new Set(["openid", "email"])
    const now = yield* Clock.currentTimeMillis
    const { consent } = yield* endpoints
    const client = yield* clientId

    for (const name of request.operations) {
      const operation = operations.find((item) => item.name === name && item.provider === "google")

      if (!operation?.scopes[0]) return yield* reject("Invalid")

      scopes.add(operation.scopes[0])

      if (operation.target === "calendar") scopes.add("https://www.googleapis.com/auth/calendar.calendarlist.readonly")
      if (operation.target === "tasklist") scopes.add("https://www.googleapis.com/auth/tasks.readonly")
      if (["file", "document", "presentation", "spreadsheet"].includes(operation.target)) {
        scopes.add("https://www.googleapis.com/auth/drive.metadata.readonly")
      }
    }

    const [previous] = request.reconnect
      ? yield* db.select().from(connections).where(
        and(
          eq(connections.id, request.reconnect),
          eq(connections.owner, principal.owner),
          eq(connections.provider, "google")
        )
      )
      : []

    if (request.reconnect && !previous) return yield* reject("Missing")

    const state = opaqueToken()
    const verifier = sha256Base64Url(session + "." + state)

    yield* db.delete(authorizations).where(lt(authorizations.expires, now))
    yield* db.insert(authorizations).values({
      state: sha256Base64Url(state),
      owner: principal.owner,
      session: sha256Base64Url(session),
      callback,
      label: request.label,
      reconnect: previous?.id,
      revision: previous?.revision,
      expires: now + 300000
    })

    const query = new URLSearchParams({
      client_id: client,
      redirect_uri: callback,
      response_type: "code",
      access_type: "offline",
      scope: [...scopes].join(" "),
      prompt: "select_account consent",
      state,
      code_challenge: sha256Base64Url(verifier),
      code_challenge_method: "S256"
    })

    return { url: consent + "?" + query }
  }
)

/**
 * Consumes state before the network call so a failed exchange cannot replay the callback.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const finish = Effect.fn("Google.callback")(
  function*(principal: Principal, session: string, callback: string, state: string, code?: string) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis

    const [flow] = yield* db.delete(authorizations).where(
      and(
        eq(authorizations.state, sha256Base64Url(state)),
        eq(authorizations.owner, principal.owner),
        eq(authorizations.session, sha256Base64Url(session)),
        eq(authorizations.callback, callback),
        gt(authorizations.expires, now)
      )
    ).returning()

    if (!flow || !code) return yield* reject("Denied")

    const token = yield* exchange({
      code,
      redirect_uri: callback,
      grant_type: "authorization_code",
      code_verifier: sha256Base64Url(session + "." + state)
    })

    if (!token.refresh || !token.scopes?.length) return yield* reject("Reauthorize")

    return {
      flow,
      token: { access: token.access, refresh: token.refresh },
      expires: token.expires,
      scopes: token.scopes
    }
  }
)

/**
 * Preserves the current refresh token unless Google rotates it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const refresh = Effect.fn("Google.refresh")(function*(previous: string) {
  const token = yield* exchange({ grant_type: "refresh_token", refresh_token: previous })

  return { ...token, refresh: token.refresh ?? previous }
})

/**
 * Requests remote revocation after local access has stopped.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revoke = (token: string) => post("/revoke", { token })
