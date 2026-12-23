import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { credential } from "@envoyos/integrations/Access"
import * as Bindings from "@envoyos/integrations/Bindings"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { list as listConnections } from "@envoyos/integrations/connections/Metadata"
import { finishImport, importOpenApi } from "@envoyos/integrations/connections/OpenApi"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import { probe } from "@envoyos/integrations/Health"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import * as ApiAuthorization from "@envoyos/integrations/providers/ApiAuthorization"
import * as ApiClients from "@envoyos/integrations/providers/ApiClients"
import { connections } from "@envoyos/integrations/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { ConfigProvider, Effect, Layer, Redacted } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { callback, invocation, type Receiver, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { Postgres } from "../setup/Postgres.ts"

const booksOrigin = "https://books.example.com"

const booksSource = {
  namespace: "books",
  label: "Books",
  server: booksOrigin,
  selected: ["list"],
  document: {
    openapi: "3.1.0",
    security: [{ reader: ["books"] }],
    components: {
      securitySchemes: {
        reader: {
          type: "oauth2",
          flows: {
            authorizationCode: {
              authorizationUrl: booksOrigin + "/authorize",
              tokenUrl: booksOrigin + "/token",
              scopes: { books: "List books" }
            }
          }
        }
      }
    },
    paths: { "/books": { get: { operationId: "list" } } }
  }
}

const booksDiscovery = { origin: booksOrigin, issuer: "", authorization: "", token: "", revocation: "" }

const booksManual = {
  ...booksDiscovery,
  authorization: booksOrigin + "/authorize",
  token: booksOrigin + "/token",
  revocation: booksOrigin + "/revoke"
}

// Registers an OAuth client for the books issuer. `connect` finishes an import and checks that the callback is bound
// to its redirect, uses PKCE and names the resource only on the registered callback.
const booksIssuer = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner, challenges } = receiver
  const api = new URL(callback).origin
  const setup = yield* ApiClients.setup(owner, api, booksDiscovery)
  const args = {
    source: booksSource,
    discovery: booksDiscovery,
    callback: setup.callback,
    mode: "register" as const,
    method: "none" as const,
    scopes: ["books", "offline_access"]
  }

  const connect = Effect.fnUntraced(function*(input: Parameters<typeof ApiAuthorization.start>[2]) {
    const url = new URL((yield* ApiAuthorization.start(owner, api, input)).url)
    const state = url.searchParams.get("state")!
    const code = randomUUID()
    challenges.set(code, url.searchParams.get("code_challenge")!)
    assert.equal(url.searchParams.get("code_challenge_method"), "S256")
    const redirect = url.searchParams.get("redirect_uri")!
    assert.equal(url.searchParams.get("resource"), redirect === setup.callback ? booksOrigin : null)
    const finish = (target: string) => finishImport(owner, target, state, code, booksOrigin)

    yield* finish(redirect + "/other").pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
    const account = yield* finish(redirect)
    yield* finish(redirect).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))

    return account
  })

  return { api, setup, args, connect }
})

// Imports the books API through the registered client and binds alpha to list books.
const booksAccount = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const context = yield* booksIssuer(receiver)
  const account = yield* context.connect(context.args)

  yield* discoverTargets(owner, account.id, "server")

  const operation = "openapi.books.list"
  const grant = yield* Bindings.assign(owner, {
    app: "alpha",
    kind: "server",
    connection: account.id,
    slot: "reading",
    environment: "development",
    target: booksOrigin,
    operations: [operation]
  })
  const call = () => Invoke.invoke(owner, "alpha", { ...invocation(grant, operation), input: {} })

  return { ...context, account, call }
})

// Lets the books refresh drop the API scope once the token expires.
const booksReauthorize = Effect.fnUntraced(function*(receiver: Receiver) {
  const context = yield* booksAccount(receiver)

  yield* TestClock.adjust("1 hour")
  receiver.failures.reducedScope = true
  const refused = yield* credential(receiver.owner, context.account.id).pipe(Effect.flip)
  receiver.failures.reducedScope = false

  return { ...context, refused }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Imported OAuth APIs", (it) => {
  it.effect("refuses an OAuth authorization without scopes or at another callback", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { api, setup, args } = yield* booksIssuer(receiver)

        assert.isTrue(setup.metadata)
        yield* ApiAuthorization.start(owner, api, { ...args, scopes: [] }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
        )
        yield* ApiAuthorization.start(owner, api, { ...args, callback }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
      })
    ))

  it.effect("refuses importing an OAuth API without its authorization", () =>
    withProviders(({ owner }) =>
      importOpenApi(owner, booksSource).pipe(expectFailure({ _tag: "IntegrationError", reason: "Invalid" }))
    ))

  it.effect("finishes an OAuth import only at its redirect and only once", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { connect, args } = yield* booksIssuer(receiver)

        const account = yield* connect(args)

        assert.isTrue(account.oauth)
      })
    ))

  it.effect("refuses an OAuth callback that does not name the issuer", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, challenges } = receiver
        const { api, args } = yield* booksIssuer(receiver)
        const unsigned = new URL(
          (yield* ApiAuthorization.start(owner, api, { ...args, source: { ...booksSource, namespace: "unsigned" } }))
            .url
        )
        const code = randomUUID()
        challenges.set(code, unsigned.searchParams.get("code_challenge")!)

        yield* finishImport(
          owner,
          unsigned.searchParams.get("redirect_uri")!,
          unsigned.searchParams.get("state")!,
          code
        ).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))

  it.effect("calls an imported OAuth API with the account's token", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { call } = yield* booksAccount(receiver)

        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
      })
    ))

  it.effect("refreshes an imported OAuth token once before it expires and reuses it", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, refreshes } = receiver
        const { account } = yield* booksAccount(receiver)
        const [{ expires }] = yield* (yield* Database).select({ expires: connections.expires }).from(connections)
          .where(eq(connections.id, account.id))

        // The probe sleeps until the minute before the token expires instead of polling on a fixed cadence.
        assert.deepStrictEqual(yield* probe(owner.apps, 8), Scheduler.Outcome.Idle({ next: expires! - 60000 }))

        yield* TestClock.adjust("3541 seconds")
        yield* probe(owner.apps, 8)

        assert.include((yield* listConnections(owner.owner, account.id))[0], { health: "healthy" })
        assert.lengthOf(refreshes, 1)
        yield* credential(owner, account.id)
        assert.lengthOf(refreshes, 1)
      })
    ))

  it.effect("reuses a saved OAuth client for another account", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { api, args, account, connect } = yield* booksAccount(receiver)

        assert.isTrue((yield* ApiClients.setup(receiver.owner, api, booksDiscovery)).saved)
        const other = yield* connect({ ...args, source: { ...booksSource, namespace: "second" }, mode: "saved" })

        assert.notEqual(other.id, account.id)
      })
    ))

  it.effect("connects through the issuer's published metadata", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { args, connect } = yield* booksAccount(receiver)

        const metadata = yield* connect({ ...args, source: { ...booksSource, namespace: "third" }, mode: "metadata" })

        assert.isTrue(metadata.oauth)
      })
    ))

  it.effect("refuses a manual issuer whose authorization URL carries a scope", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { api } = yield* booksIssuer(receiver)

        yield* ApiClients.setup(receiver.owner, api, {
          ...booksManual,
          authorization: booksOrigin + "/authorize?scope=admin"
        }).pipe(expectFailure({ _tag: "IntegrationError", reason: "Invalid" }))
      })
    ))

  it.effect("registers a separate unsaved callback for a manual issuer", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { api, setup } = yield* booksIssuer(receiver)

        const registration = yield* ApiClients.setup(receiver.owner, api, booksManual)

        assert.notEqual(registration.callback, setup.callback)
        assert.isFalse(registration.saved)
      })
    ))

  it.effect("authenticates a configured OAuth client with its secret in the token request body", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { api, args, connect } = yield* booksIssuer(receiver)
        const registration = yield* ApiClients.setup(receiver.owner, api, booksManual)
        const secret = randomUUID()
        const configured = Layer.fresh(IntegrationsConfig.layer).pipe(
          Layer.provide(ConfigProvider.layerAdd(ConfigProvider.fromUnknown({
            OPENAPI_OAUTH_CLIENTS: JSON.stringify({
              [registration.callback]: { id: "configured", secret, method: "client_secret_post" }
            })
          })))
        )

        yield* connect({
          ...args,
          callback: registration.callback,
          discovery: booksManual,
          source: { ...booksSource, namespace: "configured" },
          mode: "saved"
        }).pipe(Effect.provide(configured))

        assert.include(receiver.clientAuth, "configured:" + secret)
      })
    ))

  it.effect("authenticates a manual OAuth client with basic auth and never lists its secret", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, clientAuth } = receiver
        const { api, args, connect } = yield* booksIssuer(receiver)
        const registration = yield* ApiClients.setup(owner, api, booksManual)
        const secret = randomUUID()

        yield* connect({
          ...args,
          callback: registration.callback,
          discovery: booksManual,
          source: { ...booksSource, namespace: "manual" },
          mode: "manual",
          clientId: "manual",
          method: "client_secret_basic",
          clientSecret: Redacted.make(secret)
        })

        assert.include(clientAuth, "Basic " + Buffer.from("manual:" + secret).toString("base64"))
        assert.notInclude(JSON.stringify(yield* listConnections(owner.owner)), secret)
      })
    ))

  it.effect("refreshes an imported OAuth token the API rejects as expired and retries", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { call } = yield* booksAccount(receiver)

        receiver.failures.expireRead = true

        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
        assert.lengthOf(receiver.refreshes, 1)
      })
    ))

  it.effect("asks to reauthorize an imported account whose refresh drops the API scope", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, refused } = yield* booksReauthorize(receiver)

        assert.include(refused, { _tag: "IntegrationError", reason: "Reauthorize" })
        assert.equal((yield* listConnections(receiver.owner.owner, account.id))[0].state, "reauthorize")
      })
    ))

  it.effect("reconnects an imported account that needs consent in place", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, connect, call } = yield* booksReauthorize(receiver)

        const renewed = yield* connect({ reconnect: account.id })

        assert.equal(renewed.id, account.id)
        assert.deepStrictEqual((yield* call()).data, { title: "Ocean" })
      })
    ))

  it.effect("revokes only the imported account that disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { args, account, connect } = yield* booksAccount(receiver)
        const other = yield* connect({ ...args, source: { ...booksSource, namespace: "second" }, mode: "saved" })

        assert.equal((yield* disconnectConnection(owner, account.id)).revocation, "confirmed")

        assert.equal((yield* listConnections(owner.owner, other.id))[0].state, "active")
      })
    ))
})
