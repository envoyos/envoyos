import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken, secretHex } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { authorizationRoutes } from "@envoyos/mcp/Authorization"
import { clients, invocations, requests } from "@envoyos/mcp/Schema"
import { server } from "@envoyos/mcp/Server"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { eq } from "drizzle-orm"
import { Cause, ConfigProvider, Effect, FileSystem, Layer, Logger } from "effect"
import type { UnknownError } from "effect/Cause"
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { audience, systemReads } from "../fixtures/McpReports.ts"
import { configs } from "../fixtures/ServerServices.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { Postgres } from "../setup/Postgres.ts"

const metadataHost = "client.example.com"

// Serves a client metadata document that declares `redirects`, and runs `test` against an MCP server whose outbound
// client document requests reach it. Each call gets its own client ID, since pending requests are capped per client.
// `authorize` starts a request for `redirect` and `fetches` counts document reads.
const withClientDocument = Effect.fnUntraced(function*<A, E, R>(
  redirects: ReadonlyArray<string>,
  test: (context: {
    readonly owner: { readonly owner: OwnerId; readonly apps: ReadonlyArray<string> }
    readonly base: string
    readonly clientId: string
    readonly fetches: () => number
    readonly authorize: (redirect: string) => Effect.Effect<Response, UnknownError>
  }) => Effect.Effect<A, E, R>
) {
  const { runtime } = yield* Postgres
  const owner = { owner: OwnerId.make(randomUUID()), apps: ["alpha"] }
  const clientId = "https://" + metadataHost + "/" + randomUUID() + ".json"
  let fetches = 0

  const metadata = createServer((_, response) => {
    fetches++
    response.writeHead(200, { "content-type": "application/json" })
    response.end(JSON.stringify({ client_id: clientId, client_name: "Example", redirect_uris: redirects }))
  })

  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      metadata.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () => Effect.sync(() => metadata.close())
  )

  const address = metadata.address()

  if (!address || typeof address === "string") return yield* Effect.die("Failed to start the metadata server")

  // Fixture mode sends outbound client document requests to the loopback metadata server.
  const services = Layer.merge(Credentials.optionalLayer, Layer.fresh(configs)).pipe(
    Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown({
      FIXTURES: "true",
      DEV_VAULT_KEY: secretHex(),
      PROVIDER_FIXTURE_ORIGIN: "http://127.0.0.1:" + address.port,
      ENVIRONMENT: "development"
    }))),
    Layer.provide(FileSystem.layerNoop({}))
  )

  const api = HttpRouter.serve(
    Layer.merge(
      authorizationRoutes(audience, "https://console.os.localhost"),
      server(audience, owner.apps, "https://console.os.localhost")
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
    Layer.provideMerge([runtime, services, systemReads])
  )

  return yield* Effect.gen(function*() {
    const base = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address))
    const authorize = (redirect: string) =>
      Effect.tryPromise(() =>
        fetch(
          base + "/oauth/authorize?" + new URLSearchParams({
            response_type: "code",
            client_id: clientId,
            redirect_uri: redirect,
            resource: audience,
            code_challenge: sha256Base64Url(opaqueToken()),
            code_challenge_method: "S256"
          }),
          { redirect: "manual" }
        )
      )

    return yield* test({ owner, base, clientId, fetches: () => fetches, authorize })
  }).pipe(Effect.provide(api))
})

layer(Postgres.layer, { timeout: "90 seconds" })("MCP authorization", (it) => {
  it.effect("fetches a client document once and refuses repeated authorization cheaply", () =>
    withClientDocument(
      ["https://" + metadataHost + "/callback"],
      ({ owner, base, clientId, fetches, authorize: start }) =>
        Effect.gen(function*() {
          const db = yield* Database
          const authorize = () => start("https://" + metadataHost + "/callback")

          for (let attempt = 0; attempt < 10; attempt++) {
            assert.strictEqual((yield* authorize()).status, 303)
          }

          const refused = yield* authorize()

          assert.strictEqual(fetches(), 1)
          assert.strictEqual(yield* db.$count(requests, eq(requests.clientId, clientId)), 10)
          assert.strictEqual(refused.status, 503)
          assert.deepEqual(yield* Effect.tryPromise(() => refused.json()), { error: "temporarily_unavailable" })

          const bearer = opaqueToken()
          const [revoked] = yield* db.insert(clients).values({
            owner: owner.owner,
            name: "Revoked",
            scopes: [{ app: "alpha", prompts: false, resources: false }],
            discovery: "direct",
            audience,
            clientId: "envoyos-desktop",
            redirect: "http://127.0.0.1:9123/callback",
            ongoing: false,
            challenge: sha256Base64Url(opaqueToken()),
            digest: sha256Base64Url(bearer),
            accessExpires: Date.UTC(2100, 0, 1),
            created: 0,
            expires: Date.UTC(2100, 0, 1),
            revoked: true,
            window: 0
          }).returning()

          for (let attempt = 0; attempt < 10; attempt++) {
            const denied = yield* Effect.tryPromise(() =>
              fetch(base + "/mcp", { headers: { authorization: "Bearer " + bearer } })
            )
            assert.strictEqual(denied.status, 401)
          }

          assert.strictEqual(yield* db.$count(invocations, eq(invocations.client, revoked.id)), 1)
        })
    ).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("accepts a declared loopback redirect on any port, for that host and path only", () =>
    withClientDocument(
      ["http://localhost/callback", "http://127.0.0.1/callback", "https://" + metadataHost + "/callback"],
      ({ authorize }) =>
        Effect.gen(function*() {
          const status = (redirect: string) => Effect.map(authorize(redirect), (response) => response.status)

          assert.strictEqual(yield* status("http://localhost:3118/callback"), 303)
          assert.strictEqual(yield* status("http://127.0.0.1:51234/callback"), 303)
          assert.strictEqual(yield* status("http://localhost/callback"), 303)

          assert.strictEqual(yield* status("http://[::1]:3118/callback"), 400)
          assert.strictEqual(yield* status("http://localhost:3118/other"), 400)
          assert.strictEqual(yield* status("http://localhost:3118/callback?next=1"), 400)
          assert.strictEqual(yield* status("https://localhost:3118/callback"), 400)
          assert.strictEqual(yield* status("https://" + metadataHost + ":8443/callback"), 400)
        })
    ).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("logs database failures on the OAuth and session paths before refusing", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const account = OwnerId.make(randomUUID())
      const failures: Array<string> = []
      const capture = Logger.make<unknown, void>(({ message, cause }) => {
        if (Cause.hasFails(cause)) failures.push(String(message))
      })
      const services = Layer.merge(Credentials.optionalLayer, Layer.fresh(configs)).pipe(
        Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown({
          DEV_VAULT_KEY: secretHex(),
          ENVIRONMENT: "development"
        }))),
        Layer.provide(FileSystem.layerNoop({}))
      )
      const api = HttpRouter.serve(
        Layer.merge(
          authorizationRoutes(audience, "https://console.os.localhost"),
          server(audience, ["alpha"], "https://console.os.localhost")
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(
        Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
        Layer.provideMerge([runtime, services, systemReads, Logger.layer([capture])])
      )

      yield* Effect.gen(function*() {
        const base = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address))
        const db = yield* Database
        const bearer = opaqueToken()

        yield* db.insert(owner).values({ id: account }).onConflictDoNothing()
        yield* db.insert(clients).values({
          owner: account,
          name: "Editor",
          scopes: [{ app: "alpha", prompts: false, resources: false }],
          discovery: "direct",
          audience,
          clientId: "envoyos-desktop",
          redirect: "http://127.0.0.1:9123/callback",
          ongoing: false,
          challenge: sha256Base64Url(opaqueToken()),
          digest: sha256Base64Url(bearer),
          accessExpires: Date.UTC(2100, 0, 1),
          created: 0,
          expires: Date.UTC(2100, 0, 1),
          window: 0
        })

        const authorize = Effect.tryPromise(() =>
          fetch(
            base + "/oauth/authorize?" + new URLSearchParams({
              response_type: "code",
              client_id: "envoyos-desktop",
              redirect_uri: "http://127.0.0.1:9123/callback",
              resource: audience,
              code_challenge: sha256Base64Url(opaqueToken()),
              code_challenge_method: "S256"
            }),
            { redirect: "manual" }
          )
        )
        const token = Effect.tryPromise(() =>
          fetch(base + "/oauth/token", {
            method: "POST",
            body: new URLSearchParams({
              grant_type: "authorization_code",
              client_id: "envoyos-desktop",
              resource: audience,
              code: opaqueToken()
            })
          })
        )
        const initialize = Effect.tryPromise(() =>
          fetch(base + "/mcp", {
            method: "POST",
            headers: {
              authorization: "Bearer " + bearer,
              "content-type": "application/json",
              accept: "application/json, text/event-stream"
            },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method: "initialize",
              params: {
                protocolVersion: "2025-11-25",
                capabilities: {},
                clientInfo: { name: "test", version: "1.0.0" }
              }
            })
          })
        )

        assert.strictEqual((yield* withoutTable("mcp.requests", authorize)).status, 503)
        assert.strictEqual((yield* withoutTable("mcp.clients", token)).status, 503)
        assert.strictEqual((yield* withoutTable("mcp.sessions", initialize)).status, 503)
        assert.deepStrictEqual(failures, [
          "MCP authorization failed",
          "MCP token exchange failed",
          "MCP session bookkeeping failed"
        ])
      }).pipe(Effect.provide(api))
    }).pipe(Effect.provide(FetchHttpClient.layer)))
})
