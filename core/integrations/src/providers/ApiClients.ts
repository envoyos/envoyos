/**
 * Store a separate encrypted OAuth registration for each reviewed resource and issuer.
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { apiConsent, type discovery, providerSetup } from "@envoyos/protocol/OpenApiOAuth"
import { and, desc, eq } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { authority, fresh, type Principal, reject } from "../Authority.ts"
import { IntegrationsConfig } from "../IntegrationsConfig.ts"
import { apiClients } from "../Schema.ts"
import { clientDocument, request, settings } from "./ApiDiscovery.ts"

const credentials = Schema.Struct({
  id: Schema.NonEmptyString,
  secret: Schema.String,
  method: apiConsent.fields.method
})

const registration = Schema.Struct({ config: providerSetup, ...credentials.fields })

type Client = typeof registration.Type

const configured = Effect.fnUntraced(function*(callback: string) {
  const value = (yield* IntegrationsConfig).apiClients

  const clients = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Record(Schema.String, credentials)))(
    Redacted.value(value)
  )
    .pipe(Effect.mapError(() => reject("Invalid")))

  return clients[callback]
})

const saved = Effect.fnUntraced(function*(principal: Principal, callback: string) {
  const db = yield* Database
  const [client] = yield* db.select({ id: apiClients.id }).from(apiClients)
    .where(and(eq(apiClients.owner, principal.owner), eq(apiClients.callback, callback)))
    .orderBy(desc(apiClients.created)).limit(1)

  return client?.id
})

/**
 * Discovers an API's OAuth settings for the owner and reports whether a client is already saved or configured for its
 * callback.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const setup = Effect.fn("OpenApi.setup")(
  function*(principal: Principal, api: string, input: typeof discovery.Type) {
    yield* fresh(principal)
    const config = yield* settings(api, input)

    return { ...config, saved: !!((yield* saved(principal, config.callback)) || (yield* configured(config.callback))) }
  }
)

/**
 * Decrypts one of the owner's stored OAuth client registrations.
 *
 * @internal
 */
export const load = Effect.fnUntraced(function*(principal: Principal, id: string) {
  const db = yield* Database
  const vault = yield* Credentials

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.select().from(apiClients).where(
      and(eq(apiClients.id, id), eq(apiClients.owner, principal.owner))
    )

    if (!row) return yield* reject("Missing")

    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)

    return yield* asPrincipal(
      vault.use(
        row.credential,
        "api-client",
        id,
        (value) =>
          Schema.decodeUnknownEffect(Schema.fromJsonString(registration))(Redacted.value(value)).pipe(
            Effect.mapError(() => reject("Invalid"))
          )
      )
    )
  }))
})

const register = Effect.fnUntraced(function*(config: Client["config"], args: typeof apiConsent.Type) {
  if (args.mode === "metadata" && config.metadata) {
    return { id: clientDocument(config.callback).client_id, secret: "", method: "none" as const }
  }

  if (args.mode === "manual" && args.clientId) {
    return {
      id: args.clientId,
      secret: args.clientSecret ? Redacted.value(args.clientSecret) : "",
      method: args.method
    }
  }

  if (args.mode === "saved") {
    const client = yield* configured(config.callback)
    if (client) return client
  }

  if (args.mode !== "register" || !config.registration) return yield* reject("Invalid")

  const { client_id: _, ...document } = clientDocument(config.callback)
  const response = yield* request(config.registration, {
    type: "application/json",
    body: JSON.stringify({
      ...document,
      token_endpoint_auth_method: args.method,
      ...args.scopes.length && { scope: args.scopes.join(" ") }
    })
  })

  if (
    !response || typeof response.client_id !== "string" || !response.client_id ||
    response.token_endpoint_auth_method !== undefined && response.token_endpoint_auth_method !== args.method
  ) return yield* reject("Invalid")

  return {
    id: response.client_id,
    secret: typeof response.client_secret === "string" ? response.client_secret : "",
    method: args.method
  }
})

/**
 * Returns the OAuth client a consent selects: a saved registration, or a new one that is sealed and stored.
 *
 * @internal
 */
export const resolveClient = Effect.fnUntraced(
  function*(principal: Principal, api: string, args: typeof apiConsent.Type) {
    const config = yield* setup(principal, api, args.discovery)

    if (config.callback !== args.callback) return yield* reject("Conflict")
    if (args.mode === "saved") {
      const id = yield* saved(principal, config.callback)
      if (id) return { id, client: yield* load(principal, id) }
    }

    const client = { config, ...yield* register(config, args) }
    if ((client.method === "none") !== !client.secret) return yield* reject("Invalid")

    const db = yield* Database
    const vault = yield* Credentials
    const id = randomUUID()

    yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const credential = yield* asPrincipal(vault.store("api-client", id, Redacted.make(JSON.stringify(client))))
      yield* tx.insert(apiClients).values({
        id,
        owner: principal.owner,
        credential,
        callback: config.callback,
        created: now
      })
    }))

    return { id, client }
  }
)

const send = Effect.fnUntraced(function*(client: Client, endpoint: string, params: Record<string, string>) {
  const fields = new URLSearchParams(params)
  if (client.method !== "client_secret_basic") fields.set("client_id", client.id)
  if (client.method === "client_secret_post") fields.set("client_secret", client.secret)

  const encode = (s: string) => new URLSearchParams({ x: s }).toString().slice(2)

  return yield* request(endpoint, {
    type: "application/x-www-form-urlencoded",
    body: fields.toString(),
    ...client.method === "client_secret_basic" &&
      { basic: Buffer.from(encode(client.id) + ":" + encode(client.secret)).toString("base64") }
  })
})

const token = Schema.Struct({
  access_token: Schema.String.check(Schema.isPattern(/^[\x21-\x7e]+$/)),
  refresh_token: Schema.optionalKey(Schema.NonEmptyString),
  expires_in: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(315360000))),
  token_type: Schema.String.check(Schema.isPattern(/^Bearer$/i)),
  scope: Schema.optionalKey(Schema.String)
})

/**
 * Exchanges a grant at the client's token endpoint. The expiry is in Unix milliseconds, and a refresh without a new
 * refresh token keeps the old one.
 *
 * @internal
 */
export const exchange = Effect.fnUntraced(function*(client: Client, grant: Record<string, string>) {
  const response = yield* send(client, client.config.token, {
    ...grant,
    ...client.config.resource && { resource: client.config.resource }
  })

  const value = yield* Schema.decodeUnknownEffect(token)(response).pipe(Effect.mapError(() => reject("Reauthorize")))
  const now = yield* Clock.currentTimeMillis

  return {
    access: value.access_token,
    refresh: value.refresh_token ?? grant.refresh_token,
    expires: value.expires_in ? now + value.expires_in * 1000 : null,
    scopes: value.scope?.split(/\s+/).filter(Boolean)
  }
})

/**
 * Refreshes an access token with the stored client registration.
 *
 * @internal
 */
export const refresh = Effect.fnUntraced(function*(principal: Principal, id: string, previous: string) {
  return yield* exchange(yield* load(principal, id), { grant_type: "refresh_token", refresh_token: previous })
})

/**
 * Revokes a token at the client's revocation endpoint. Fails with `Unavailable` when the provider has none.
 *
 * @internal
 */
export const revoke = Effect.fnUntraced(function*(principal: Principal, id: string, token: string) {
  const client = yield* load(principal, id)

  if (!client.config.revocation) return yield* reject("Unavailable")

  yield* send(client, client.config.revocation, { token })
})
