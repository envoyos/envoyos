/**
 * Provider web authorization with a one-use session-bound verifier and fixed provider endpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import { type Authorize, consentOrigins, OAuthProvider } from "@envoyos/protocol/Integrations"
import { and, eq, gt, lt } from "drizzle-orm"
import { ByteSize, Clock, Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpIncomingMessage } from "effect/http"

import { fresh, IntegrationError, type Principal, reject } from "../Authority.ts"
import { retryAfterSeconds, tokenFailure } from "../Failures.ts"
import { IntegrationsConfig } from "../IntegrationsConfig.ts"
import { authorizations, connections } from "../Schema.ts"
import { operations } from "./Operations.ts"

type Provider = typeof OAuthProvider.Type
const routes = {
  google: ["/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token", "https://oauth2.googleapis.com/revoke"],
  github: ["/login/oauth/authorize", "https://github.com/login/oauth/access_token", ""],
  vercel: [
    "/oauth/authorize",
    "https://api.vercel.com/login/oauth/token",
    "https://api.vercel.com/login/oauth/token/revoke"
  ],
  cloudflare: ["/oauth2/auth", "https://dash.cloudflare.com/oauth2/token", "https://dash.cloudflare.com/oauth2/revoke"],
  resend: ["/oauth/authorize", "https://api.resend.com/oauth/token", "https://api.resend.com/oauth/revoke"],
  posthog: ["/oauth/authorize/", "https://oauth.posthog.com/oauth/token/", "https://oauth.posthog.com/oauth/revoke/"]
} as const

const keysFor = (provider: Provider) => {
  const prefix = provider.toUpperCase() + "_CLIENT_"
  return { id: prefix + "ID", secret: prefix + "SECRET", scopes: prefix + "SCOPES" }
}

/**
 * Lists each OAuth provider with its callback URL and the configuration keys that are still unset.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inventory = Effect.fnUntraced(function*(origin: string) {
  const config = yield* IntegrationsConfig
  const blank = (value: string | Redacted.Redacted<string> | undefined) =>
    value === undefined || !(typeof value === "string" ? value : Redacted.value(value)).trim()

  return OAuthProvider.literals.map((provider) => {
    const keys = keysFor(provider)
    const client = config.oauth[provider]
    const settings: ReadonlyArray<readonly [string, string | Redacted.Redacted<string> | undefined]> = [
      [keys.id, client.id],
      ...provider === "github" ? [["GITHUB_INSTALLATION_ID", config.githubInstallationId] as const] : [],
      ...provider === "resend" ? [] : [[keys.secret, client.secret] as const],
      ...provider === "posthog" || provider === "cloudflare" ? [[keys.scopes, client.scopes] as const] : []
    ]
    const missing = settings.filter(([, value]) => blank(value)).map(([name]) => name)

    return { provider, callback: origin + "/integrations/" + provider + "/callback", missing }
  })
})

const endpoints = Effect.fnUntraced(function*(provider: Provider) {
  const override = (yield* IntegrationsConfig).fixtureOrigin

  if (override !== undefined) {
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(override)) return yield* reject("Invalid")

    return {
      consent: override + "/authorize",
      token: override + "/token",
      revoke: override + "/revoke"
    }
  }

  const [path, token, revoke] = routes[provider]
  return { consent: consentOrigins[provider] + path, token, revoke }
})

const tokenResponse = Schema.Struct({
  access_token: Schema.NonEmptyString,
  refresh_token: Schema.optionalKey(Schema.NonEmptyString),
  expires_in: Schema.Int.check(Schema.isGreaterThan(0)),
  scope: Schema.optionalKey(Schema.String)
})

const tokenError = Schema.Struct({ error: Schema.optionalKey(Schema.String) })

const post = Effect.fnUntraced(
  function*(provider: Provider, path: "token" | "revoke", fields: Record<string, string>) {
    const endpoint = (yield* endpoints(provider))[path]
    const github = provider === "github" && path === "revoke" && !endpoint
    if (!endpoint && !github) return yield* reject("Unavailable")
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* client.execute(
      github ?
        HttpClientRequest.make("DELETE")(
          "https://api.github.com/applications/" + encodeURIComponent(fields.client_id) + "/token"
        )
          .pipe(
            HttpClientRequest.setHeader("user-agent", "EnvoyOS"),
            HttpClientRequest.basicAuth(fields.client_id, fields.client_secret),
            HttpClientRequest.bodyJsonUnsafe({ access_token: fields.token })
          ) :
        HttpClientRequest.post(endpoint).pipe(
          HttpClientRequest.setHeader("accept", "application/json"),
          HttpClientRequest.bodyUrlParams(fields)
        )
    )

    if (response.status < 200 || response.status >= 300) {
      const code = yield* response.json.pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(tokenError)),
        Effect.map((body) => body.error),
        Effect.orElseSucceed(() => undefined)
      )
      const reason = tokenFailure(response.status, code, "provider")

      if (code === "invalid_client" || code === "unauthorized_client") {
        yield* Effect.logError("The provider rejected its OAuth client. Check " + keysFor(provider).id + ".")
      }

      return yield* new IntegrationError({
        reason,
        ...reason === "Limited" && { retryAfter: retryAfterSeconds(response.headers["retry-after"]) }
      })
    }
    if (path === "revoke") return {}

    return yield* response.json
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(65536)),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  Effect.timeout("10 seconds"),
  Effect.mapError((error) => error._tag === "IntegrationError" ? error : reject("Unavailable")),
  (effect, _provider, path) => outside("oauth." + path)(effect)
)

const clientFields = Effect.fnUntraced(function*(provider: Provider) {
  const { id: client_id, secret } = (yield* IntegrationsConfig).oauth[provider]
  if (client_id === undefined) return yield* reject("Unavailable")
  if (provider === "resend") return { client_id }
  if (secret === undefined) return yield* reject("Unavailable")
  return { client_id, client_secret: Redacted.value(secret) }
})

const exchange = Effect.fnUntraced(function*(provider: Provider, grant: Record<string, string>) {
  const fields = yield* clientFields(provider)
  const response = yield* post(provider, "token", { ...grant, ...fields })

  const token = yield* Schema.decodeUnknownEffect(tokenResponse)(response).pipe(
    Effect.mapError(() => reject("Reauthorize"))
  )
  const now = yield* Clock.currentTimeMillis

  return {
    access: token.access_token,
    refresh: token.refresh_token,
    expires: now + token.expires_in * 1000,
    scopes: token.scope?.split(/[ ,]+/).filter(Boolean)
  }
})

/**
 * Requests only scopes selected by the owner and the identifiers required for discovery.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const start = Effect.fn("OAuth.authorize")(
  function*(principal: Principal, callback: string, request: typeof Authorize.Type) {
    yield* fresh(principal)

    const db = yield* Database
    const provider = request.provider ?? "google"
    const scopes = new Set<string>()
    if (provider === "google") {
      if (!request.operations.length) return yield* reject("Invalid")
      scopes.add("openid")
      scopes.add("email")
    } else if (provider === "vercel") scopes.add("openid offline_access")
    else if (provider === "resend") scopes.add("full_access")
    else if (provider !== "github") {
      const configured = (yield* IntegrationsConfig).oauth[provider].scopes
      if (configured === undefined) return yield* reject("Unavailable")
      scopes.add(configured)
    }
    const now = yield* Clock.currentTimeMillis
    const { consent } = yield* endpoints(provider)
    const { client_id: client } = yield* clientFields(provider)
    if (provider === "github" && !/^[1-9]\d*$/.test((yield* IntegrationsConfig).githubInstallationId ?? "")) {
      return yield* reject("Invalid")
    }

    if (provider === "google") {
      for (const name of request.operations) {
        const operation = operations.find((item) => item.name === name && item.provider === "google")

        if (!operation?.scopes[0]) return yield* reject("Invalid")

        scopes.add(operation.scopes[0])

        if (operation.target === "calendar") {
          scopes.add("https://www.googleapis.com/auth/calendar.calendarlist.readonly")
        }
        if (operation.target === "tasklist") scopes.add("https://www.googleapis.com/auth/tasks.readonly")
        if (["file", "document", "presentation", "spreadsheet"].includes(operation.target)) {
          scopes.add("https://www.googleapis.com/auth/drive.metadata.readonly")
        }
      }
    }

    const [previous] = request.reconnect
      ? yield* db.select().from(connections).where(
        and(
          eq(connections.id, request.reconnect),
          eq(connections.owner, principal.owner),
          eq(connections.provider, provider)
        )
      )
      : []

    if (request.reconnect && !previous) return yield* reject("Missing")

    const state = opaqueToken()
    const verifier = opaqueToken()

    yield* db.delete(authorizations).where(lt(authorizations.expires, now))
    yield* db.insert(authorizations).values({
      state: sha256Base64Url(state),
      owner: principal.owner,
      verifier,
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
      ...provider === "google" && { access_type: "offline", prompt: "select_account consent" },
      ...scopes.size && { scope: [...scopes].join(" ") },
      state,
      code_challenge: sha256Base64Url(verifier),
      code_challenge_method: "S256"
    })

    return { url: consent + "?" + query }
  }
)

/**
 * Consumes state before the network call so a failed exchange cannot replay the callback. The stored flow names the
 * owner, so the callback needs no session: the owner verified recently when the flow started, and the one-use state
 * expires after five minutes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const finish = Effect.fn("OAuth.callback")(
  function*(callback: string, state: string, code?: string, provider: Provider = "google") {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis

    const [flow] = yield* db.delete(authorizations).where(
      and(
        eq(authorizations.state, sha256Base64Url(state)),
        eq(authorizations.callback, callback),
        gt(authorizations.expires, now)
      )
    ).returning()

    if (!flow || !code) return yield* reject("Denied")

    const token = yield* exchange(provider, {
      code,
      redirect_uri: callback,
      grant_type: "authorization_code",
      code_verifier: flow.verifier
    })

    if (!token.refresh || provider === "google" && !token.scopes?.length) return yield* reject("Reauthorize")

    return {
      flow,
      token: { access: token.access, refresh: token.refresh },
      expires: token.expires,
      scopes: token.scopes ?? []
    }
  }
)

/**
 * Preserves the current refresh token unless the provider rotates it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const refresh = Effect.fn("OAuth.refresh")(function*(provider: Provider, previous: string) {
  const token = yield* exchange(provider, { grant_type: "refresh_token", refresh_token: previous })

  return { ...token, refresh: token.refresh ?? previous }
})

/**
 * Requests remote revocation after local access has stopped.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revoke = Effect.fnUntraced(function*(provider: Provider, token: string) {
  const fields = provider === "google" ? {} : yield* clientFields(provider)
  return yield* post(provider, "revoke", { token, ...fields })
})
