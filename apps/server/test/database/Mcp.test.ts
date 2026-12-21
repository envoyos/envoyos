import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken, secretHex } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { Wakeups } from "@envoyos/database/Wakeups"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { vault } from "@envoyos/identity/Schema"
import * as Bindings from "@envoyos/integrations/Bindings"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { connectToken } from "@envoyos/integrations/connections/Token"
import { decide } from "@envoyos/integrations/executions/Approvals"
import { history } from "@envoyos/integrations/executions/History"
import { review } from "@envoyos/integrations/Review"
import { bindings, connections } from "@envoyos/integrations/Schema"
import * as Sync from "@envoyos/integrations/Sync"
import { Current } from "@envoyos/mcp/Access"
import { authorizationRoutes } from "@envoyos/mcp/Authorization"
import * as Clients from "@envoyos/mcp/Clients"
import * as Installed from "@envoyos/mcp/Installed"
import { clients, grants, invocations, requests } from "@envoyos/mcp/Schema"
import { server } from "@envoyos/mcp/Server"
import { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import * as Jobs from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { runs } from "@envoyos/workflows/Schema"

import { eq } from "drizzle-orm"
import { Cause, ConfigProvider, Effect, Fiber, FileSystem, Layer, Logger, Redacted, Schema, Tracer } from "effect"
import { McpClient, McpProtocol, McpSchema } from "effect/ai"
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { oauthClient } from "../fixtures/McpOAuth.ts"
import { configs } from "../fixtures/ServerServices.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { Postgres } from "../setup/Postgres.ts"
import { verifyReleases } from "./ToolReleases.ts"

const audience = "https://mcp.os.localhost/mcp"

const operation = "posthog.analytics.summary"

const mutation = "posthog.dashboards.create"

const metadataHost = "client.example.com"

layer(Postgres.layer, { timeout: "90 seconds" })("MCP access", (it) => {
  it.effect("limits discovery, invocation and report reads to current client grants", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const { owner, key, origin, services, reports, writes } = yield* providerReceiver("unused")
    const api = HttpRouter.serve(
      Layer.merge(authorizationRoutes(audience, "https://console.os.localhost"), server(audience, owner.apps)),
      { disableListenLog: true, disableLogger: true }
    ).pipe(
      Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
      Layer.provideMerge([runtime, services])
    )

    yield* Effect.gen(function*() {
      const url = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address + "/mcp"))
      const app = InstallationId.make(randomUUID())
      const { connect, post, tokens } = yield* oauthClient(url, audience, owner, app)
      const account = yield* connectToken(owner, { origin, key: Redacted.make(key), label: "Metrics" })

      yield* discoverTargets(owner, account.id, "project")

      const bind = (target: string, app = "alpha") => Bindings.assign(owner, {
        app,
        slot: "report-" + target,
        environment: "development",
        kind: "project",
        connection: account.id,
        target,
        operations: [operation, mutation]
      })

      const first = yield* bind("11")
      const other = yield* bind("22")
      const scope = { binding: first.id, revision: first.revision, operation }
      const grant = { ...scope, target: first.target }

      const report = yield* Sync.create(owner, "alpha", { ...scope, input: {}, interval: 60000 })

      yield* Sync.tick(owner.apps)

      const issued = yield* connect({
        discovery: "direct",
        scopes: [{ app: "alpha", prompts: true, resources: true }],
        ongoing: true,
        grants: [{ ...grant, app: "alpha" }]
      })

      const oldVersion = yield* Effect.tryPromise(() => fetch(url, {
        method: "POST",
        headers: {
          authorization: "Bearer " + issued.token,
          "mcp-protocol-version": "2025-06-18",
          accept: "application/json, text/event-stream",
          "content-type": "application/json"
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })
      }))
      assert.strictEqual(oldVersion.status, 400)
      let access = issued.token
      const clientLayer = McpClient.layerHttp({
        protocol: McpProtocol.v2025_11_25,
        name: "reports",
        version: "0.0.1",
        url
      }).pipe(Layer.provide(FetchHttpClient.layer))

      yield* Effect.gen(function*() {
        const client = yield* McpClient.McpClient
        const tools = yield* client.listTools()
        const summary = tools.find((tool) => tool.name === operation)

        if (!summary) return yield* Effect.die("Missing delegated report")

        assert.strictEqual(tools.filter((tool) => tool.name.startsWith("posthog.")).length, 1)
        assert.strictEqual((yield* client.listPrompts())[0]?.name, "summarize")
        assert.strictEqual((yield* client.listResources())[0]?.uri, "workspace://reports")
        assert.lengthOf(yield* Clients.sessions(owner.owner), 1)

        const result = yield* client.callTool({
          schema: Schema.Struct({ data: Schema.JsonObject }),
          tool: summary,
          arguments: { binding: first.id, key: randomUUID(), input: {} }
        })

        assert.deepEqual(result.data, { results: ["11"] })

        const code = tools.find((t) => t.name === "workspace.program")
        if (!code) return yield* Effect.die("Missing program interpreter")
        const step = {
          binding: first.id,
          operation,
          input: {},
          path: ["results"],
          where: { path: [], equals: "11" },
          take: 1
        }
        const args = { key: randomUUID(), steps: [step, { ...step, path: ["results"], map: [] }] }
        const run = client.callTool({
          tool: code,
          arguments: args,
          schema: Schema.Struct({ data: Schema.Json, receipts: Schema.Array(Schema.String) })
        })
        const done = yield* run
        assert.deepEqual(done.data, ["11"])
        assert.lengthOf(done.receipts, 2)
        assert.deepEqual(yield* run, done)

        // A failure inside the provider call may follow dispatch, so it must not read as a refusal.
        const programStates = Effect.map(
          Clients.history(owner.owner),
          (rows) => rows.filter((row) => row.operation === "workspace.program").map((row) => row.state)
        )
        const before = yield* programStates
        const lost = yield* withoutTable(
          "integrations.executions",
          client.callTool({ tool: code, arguments: { ...args, key: randomUUID() } })
        )
        assert.isTrue(lost.isError)
        const after = yield* programStates
        assert.strictEqual(
          after.filter((state) => state === "failed").length,
          before.filter((state) => state === "failed").length + 1
        )
        assert.strictEqual(
          after.filter((state) => state === "denied").length,
          before.filter((state) => state === "denied").length
        )

        for (const bad of [
          { ...args, steps: [step] },
          { key: randomUUID(), steps: [{ ...step, binding: other.id }] },
          { key: randomUUID(), steps: [{ ...step, path: ["constructor"] }] },
          { key: randomUUID(), steps: [{ ...step, code: "process.env" }] },
          { key: randomUUID(), steps: Array.from({ length: 9 }, () => step) }
        ]) {
          const refused = yield* client.callTool({ tool: code, arguments: bad })
          assert.isTrue(refused.isError)
        }
        yield* verifyReleases(owner, operation)

        const uri = "workspace://reports/" + report.id
        const content = yield* client.readResource({ uri })

        assert.include(JSON.stringify(content.contents), "11")

        const write = new McpSchema.Tool({ name: mutation, inputSchema: { type: "object" } })

        const forbidden = yield* client.callTool({
          tool: write,
          arguments: { binding: first.id, key: randomUUID(), input: { name: "Proposed" } }
        })
        const crossAccount = yield* client.callTool({
          tool: summary,
          arguments: { binding: other.id, key: randomUUID(), input: {} }
        })

        assert.strictEqual(forbidden.isError, true)
        assert.strictEqual(crossAccount.isError, true)
        assert.strictEqual(
          (yield* Clients.history(owner.owner)).filter((row) =>
            row.state === "denied" && row.operation !== "workspace.program"
          ).length,
          2
        )
        assert.deepEqual(reports, ["11", "11", "11", "11"])

        const db = yield* Database

        // A provider cooldown fails the call before any request leaves. It is a failure, not a grant denial.
        yield* db.update(connections).set({ cooldown: Date.UTC(2100, 0, 1) }).where(eq(connections.id, account.id))

        const limited = yield* client.callTool({
          tool: summary,
          arguments: { binding: first.id, key: randomUUID(), input: {} }
        })

        yield* db.update(connections).set({ cooldown: null }).where(eq(connections.id, account.id))

        assert.strictEqual(limited.isError, true)
        assert.deepEqual(
          (yield* Clients.history(owner.owner)).filter((row) => row.operation === operation).map((row) => row.state)
            .sort(),
          ["completed", "failed"]
        )
        yield* db.insert(blockedCapabilities).values({ app: "alpha", capability: "mcp" })
        const blocked = yield* client.readResource({ uri }).pipe(expectFailure({ _tag: "McpClientError" }))
        assert.containsSubset(blocked.reason, { _tag: "HttpError", status: 403 })
        yield* db.delete(blockedCapabilities).where(eq(blockedCapabilities.app, "alpha"))

        const renewed = yield* tokens(yield* post({ grant_type: "refresh_token", refresh_token: issued.refresh }))
        access = renewed.access_token
        assert.include(JSON.stringify(yield* client.readResource({ uri })), "11")
        assert.lengthOf(yield* Clients.sessions(owner.owner), 1)
        assert.strictEqual(
          (yield* Effect.tryPromise(() => fetch(url, { headers: { authorization: "Bearer " + issued.token } }))).status,
          401
        )
        yield* Clients.revoke(owner, issued.client.id, "client")
        assert.strictEqual(
          (yield* post({ grant_type: "refresh_token", refresh_token: renewed.refresh_token })).status,
          400
        )

        const revoked = yield* client.readResource({ uri }).pipe(expectFailure({ _tag: "McpClientError" }))
        assert.containsSubset(revoked.reason, { _tag: "HttpError", status: 401 })
        assert.isTrue(
          (yield* Clients.history(owner.owner)).some((item) => item.operation === "access" && item.state === "denied")
        )
      }).pipe(
        Effect.provide(clientLayer),
        Effect.provideService(FetchHttpClient.Fetch, (input, init) => {
          const headers = new Headers(init?.headers)
          headers.set("authorization", "Bearer " + access)
          return fetch(input, { ...init, headers })
        })
      )

      const db = yield* Database
      const grants = ["mcp.resources", "mcp.skills", "mcp.prompts"]
      yield* db.insert(installations).values({
        id: app,
        slug: "notes",
        origin: "https://notes.example.org",
        publisher: "test",
        digest: randomUUID(),
        credential: sha256Base64Url(opaqueToken()),
        grants,
        healthy: true,
        status: "active",
        revision: 1,
        release: {
          version: "1.0.0",
          manifestDigest: "test",
          image: "test",
          apiMajor: 1,
          schema: { min: 1, max: 1 },
          features: ["postgres"],
          manifest: {
            id: "notes",
            name: "Notes",
            description: "Notes",
            version: "1.0.0",
            format: 1,
            capabilities: { required: grants, optional: [] },
            mcp: {
              resources: [{ name: "guide", description: "Guide", text: "Private guide", mimeType: "text/plain" }],
              prompts: [{
                name: "draft",
                description: "Draft",
                template: "Write about {{topic}}{{missing}}",
                arguments: ["topic"]
              }],
              skills: [{
                name: "triage",
                description: "Triage notes",
                instructions: "Review a note",
                files: [{ path: "references/info.md", text: "For review" }]
              }]
            }
          }
        }
      })
      const content = ["notes.resource.guide", "notes.prompt.draft", "notes.skill.triage"]
      const reader = yield* connect({
        discovery: "direct",
        ongoing: true,
        grants: [],
        scopes: [{ app, revision: 1, resources: false, prompts: false, content }]
      })
      const readLayer = McpClient.layerHttp({
        protocol: McpProtocol.v2026_07_28,
        name: "reader",
        extensions: { skills: true },
        version: "1",
        url,
        headers: { authorization: "Bearer " + reader.token }
      }).pipe(Layer.provide(FetchHttpClient.layer))
      const uri = "envoyos://" + app + "/1/guide"
      const skill = "skill://" + app + "/1/triage/"
      yield* Effect.gen(function*() {
        const client = yield* McpClient.McpClient
        assert.isEmpty(yield* client.listTools())
        assert.include(JSON.stringify(yield* client.readResource({ uri })), "Private guide")
        const [prompt] = yield* client.listPrompts()
        // An undeclared placeholder renders as nothing.
        const rendered = JSON.stringify(yield* client.getPrompt({ prompt, arguments: { topic: "rivers" } }))
        assert.include(rendered, "Write about rivers")
        assert.notInclude(rendered, "undefined")
        assert.lengthOf(yield* client.listSkills(), 1)
        assert.include(JSON.stringify(yield* client.readResource({ uri: skill + "references/info.md" })), "For review")
        yield* db.update(installations).set({ revision: 2 }).where(eq(installations.id, app))

        const staleResource = yield* client.readResource({ uri }).pipe(expectFailure({ _tag: "McpClientError" }))
        assert.containsSubset(staleResource.reason, { _tag: "HttpError", status: 403 })

        const staleSkill = yield* client.getSkill({ uri: skill + "SKILL.md" }).pipe(
          expectFailure({ _tag: "McpClientError" })
        )
        assert.containsSubset(staleSkill.reason, { _tag: "HttpError", status: 403 })

        const stalePrompts = yield* client.listPrompts().pipe(expectFailure({ _tag: "McpClientError" }))
        assert.containsSubset(stalePrompts.reason, { _tag: "HttpError", status: 403 })
      }).pipe(Effect.provide(readLayer))
      yield* db.update(installations).set({ revision: 1 }).where(eq(installations.id, app))
      const second = yield* bind("22", "beta")
      const multi = {
        discovery: "dynamic" as const,
        ongoing: true,
        scopes: ["alpha", "beta"].map((app) => ({ app, resources: app === "beta", prompts: false })),
        grants: [
          { ...grant, app: "alpha" },
          { app: "beta", binding: second.id, revision: second.revision, target: second.target, operation }
        ]
      }
      const workspace = yield* connect(multi)
      const renew = { grant_type: "refresh_token", refresh_token: workspace.refresh }
      const rotated = yield* tokens(yield* post(renew))
      assert.notEqual(rotated.refresh_token, workspace.refresh)
      assert.strictEqual((yield* post(renew)).status, 400)
      assert.strictEqual((yield* post({ ...renew, refresh_token: rotated.refresh_token })).status, 400)
      assert.isTrue((yield* Clients.list(owner.owner)).find((c) => c.id === workspace.client.id)?.revoked)
      const replayed = yield* connect(multi)
      assert.strictEqual((yield* post(replayed.form)).status, 400)
      assert.strictEqual(
        (yield* Effect.tryPromise(() => fetch(url, { headers: { authorization: "Bearer " + replayed.token } }))).status,
        401
      )
      assert.isTrue((yield* Clients.list(owner.owner)).find((c) => c.id === replayed.client.id)?.revoked)

      const fresh = yield* connect(multi)
      assert.sameMembers((yield* Clients.tools(owner.owner, owner.apps, fresh.client.id)).map((t) => t.app), [
        "alpha",
        "beta"
      ])
      yield* connect({ ...multi, scopes: multi.scopes.slice(1) }).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
      )
      yield* connect({
        ...multi,
        grants: multi.grants.map((g) => ({ ...g, app: g.app === "alpha" ? "beta" : "alpha" }))
      }).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      const author = yield* connect({
        discovery: "direct",
        scopes: [{ app: "alpha", prompts: false, resources: false }],
        ongoing: true,
        grants: [{ ...grant, app: "alpha", operation: mutation }]
      })

      const modern = McpClient.layerHttp({
        protocol: McpProtocol.v2026_07_28,
        name: "editor",
        version: "0.0.1",
        url,
        headers: { authorization: "Bearer " + author.token }
      }).pipe(Layer.provide(FetchHttpClient.layer))

      yield* Effect.gen(function*() {
        const client = yield* McpClient.McpClient
        const tools = yield* client.listTools()
        const tool = tools.find((item) => item.name === mutation)

        if (!tool) return yield* Effect.die("Missing dashboard action")

        assert.isEmpty(yield* client.listResources())
        const hiddenResource = yield* client.readResource({ uri }).pipe(expectFailure({ _tag: "McpClientError" }))
        assert.containsSubset(hiddenResource.reason, { _tag: "ProtocolError", code: -32602 })
        const hiddenSkill = yield* client.readResource({ uri: skill + "references/info.md" }).pipe(
          expectFailure({ _tag: "McpClientError" })
        )
        assert.containsSubset(hiddenSkill.reason, { _tag: "ProtocolError", code: -32602 })
        assert.isEmpty(yield* client.listPrompts())
        assert.isFalse(tools.some((item) => item.name === "workspace.resources"))

        const request = { tool, arguments: { binding: first.id, key: randomUUID(), input: { name: "Proposed" } } }
        const { receipt } = yield* client.callTool({
          ...request,
          schema: Schema.Struct({ receipt: Schema.Struct({ state: Schema.String, id: Schema.String }) })
        })

        assert.strictEqual(receipt.state, "pending")

        const code = tools.find((t) => t.name === "workspace.program")
        if (!code) return yield* Effect.die("Missing program")
        const run = client.callTool({
          tool: code,
          arguments: {
            key: randomUUID(),
            steps: [{ operation: mutation, binding: first.id, input: { name: "Review" } }]
          }
        })
        const pending = yield* run
        assert.include(JSON.stringify(pending), "pending")
        const item = (yield* history(owner.owner)).find((e) => e.source === "program" && e.state === "pending")
        if (!item) return yield* Effect.die("No program receipt")
        yield* decide(owner, item.id, { digest: item.digest, action: "approve" })
        const resumed = yield* run
        assert.include(JSON.stringify(resumed), item.id)
        assert.include(JSON.stringify(resumed), "\"id\":42")
        assert.deepEqual(yield* run, resumed)
        assert.lengthOf(writes, 1)
        assert.strictEqual((yield* history(owner.owner, item.id))[0].attempts, 1)
        const approval = yield* review(owner, receipt.id)

        yield* decide(owner, receipt.id, { digest: approval.receipt.digest, action: "approve" })
        yield* Clients.revoke(owner, author.client.id, "client")

        const revokedCall = yield* client.callTool(request).pipe(expectFailure({ _tag: "McpClientError" }))

        assert.containsSubset(revokedCall.reason, { _tag: "HttpError", status: 401 })
        assert.strictEqual((yield* history(owner.owner, receipt.id))[0]?.attempts, 0)
      }).pipe(Effect.provide(modern))
    }).pipe(Effect.provide(api))
  }))

  it.effect("fetches a client document once and refuses repeated authorization cheaply", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const owner = { owner: OwnerId.make(randomUUID()), fresh: true, trace: randomUUID(), apps: ["alpha"] }
      const clientId = "https://" + metadataHost + "/client.json"
      const redirect = "https://" + metadataHost + "/callback"
      let fetches = 0

      const metadata = createServer((_, response) => {
        fetches++
        response.writeHead(200, { "content-type": "application/json" })
        response.end(JSON.stringify({ client_id: clientId, client_name: "Example", redirect_uris: [redirect] }))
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
        Layer.merge(authorizationRoutes(audience, "https://console.os.localhost"), server(audience, owner.apps)),
        { disableListenLog: true, disableLogger: true }
      ).pipe(
        Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
        Layer.provideMerge([runtime, services])
      )

      yield* Effect.gen(function*() {
        const base = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address))
        const db = yield* Database

        const authorize = () =>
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

        for (let attempt = 0; attempt < 10; attempt++) {
          assert.strictEqual((yield* authorize()).status, 303)
        }

        const refused = yield* authorize()

        assert.strictEqual(fetches, 1)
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
      }).pipe(Effect.provide(api))
    }).pipe(Effect.provide(FetchHttpClient.layer)))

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
        Layer.merge(authorizationRoutes(audience, "https://console.os.localhost"), server(audience, ["alpha"])),
        { disableListenLog: true, disableLogger: true }
      ).pipe(
        Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
        Layer.provideMerge([runtime, services, Logger.layer([capture])])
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

  it.effect("keeps MCP activity and drops delegations when their binding is deleted", () =>
    Effect.gen(function*() {
      const { backup } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const owner = OwnerId.make(randomUUID())
        const credential = randomUUID()

        yield* db.insert(vault).values({
          id: credential,
          owner,
          service: "integrations",
          purpose: "test",
          version: "v1",
          ciphertext: "sealed"
        })

        const [account] = yield* db.insert(connections).values({
          owner,
          provider: "posthog",
          origin: "https://posthog.example.com",
          subject: "metrics",
          label: "Metrics",
          credential,
          scopes: []
        }).returning()

        const [binding] = yield* db.insert(bindings).values({
          owner,
          app: "alpha",
          slot: "reports",
          environment: "development",
          connection: account.id,
          connectionRevision: account.revision,
          kind: "project",
          target: "11"
        }).returning()

        const [client] = yield* db.insert(clients).values({
          owner,
          name: "Reports",
          scopes: [{ app: "alpha", prompts: false, resources: false }],
          discovery: "direct",
          audience,
          clientId: "envoyos-desktop",
          redirect: "http://127.0.0.1:9123/callback",
          ongoing: false,
          challenge: sha256Base64Url(opaqueToken()),
          created: 0,
          expires: Date.UTC(2100, 0, 1),
          window: 0
        }).returning()

        yield* db.insert(grants).values({
          client: client.id,
          app: "alpha",
          binding: binding.id,
          revision: binding.revision,
          operation,
          target: binding.target
        })

        const [activity] = yield* db.insert(invocations).values({
          client: client.id,
          operation,
          binding: binding.id,
          state: "completed",
          trace: randomUUID(),
          started: 0
        }).returning()

        yield* db.delete(bindings).where(eq(bindings.id, binding.id))

        const [kept] = yield* db.select().from(invocations).where(eq(invocations.id, activity.id))

        assert.strictEqual(kept?.binding, null)
        assert.strictEqual(yield* db.$count(grants, eq(grants.client, client.id)), 0)
      }).pipe(Effect.provide(backup))
    }))

  it.effect("an installed tool call waits without polling", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const spans: Array<string> = []
      const tracer = Tracer.make({
        span: (options) => {
          spans.push(options.name)

          return new Tracer.NativeSpan(options)
        }
      })

      yield* Effect.gen(function*() {
        const db = yield* Database
        const app = InstallationId.make(randomUUID())

        yield* db.insert(owner).values({ id: OwnerId.make(randomUUID()) }).onConflictDoNothing()

        const [{ id: account }] = yield* db.select({ id: owner.id }).from(owner)
        const lookup = Jobs.make({
          name: "notes.lookup",
          version: 1,
          timeout: 3600000,
          attempts: 1,
          concurrency: 1,
          capabilities: ["mcp.tools"],
          input: Schema.Struct({ title: Schema.String }),
          output: Schema.Struct({ id: Schema.String })
        })
        const grants = ["jobs.run", "mcp.tools"]

        yield* db.insert(installations).values({
          id: app,
          slug: "journal",
          origin: "https://journal.example.org",
          publisher: "test",
          digest: randomUUID(),
          credential: randomUUID(),
          grants,
          healthy: true,
          status: "active",
          revision: 1,
          release: {
            version: "1.0.0",
            manifestDigest: "test",
            image: "test",
            apiMajor: 1,
            schema: { min: 1, max: 1 },
            features: ["postgres"],
            manifest: {
              id: "notes",
              name: "Notes",
              description: "Notes",
              version: "1.0.0",
              format: 1,
              capabilities: { required: grants, optional: [] },
              jobs: [lookup],
              tools: [{ name: "lookup", job: "notes.lookup", description: "Look up a note", risk: "read" }]
            }
          }
        })

        const scopes = [{
          app,
          native: "read" as const,
          tools: ["journal.lookup"],
          resources: false,
          prompts: false,
          revision: 1
        }]
        const digest = sha256Base64Url(opaqueToken())
        const [client] = yield* db.insert(clients).values({
          owner: account,
          name: "Editor",
          scopes,
          discovery: "direct",
          audience,
          clientId: "envoyos-desktop",
          redirect: "http://127.0.0.1:9123/callback",
          ongoing: false,
          challenge: sha256Base64Url(opaqueToken()),
          digest,
          accessExpires: Date.UTC(2100, 0, 1),
          created: 0,
          expires: Date.UTC(2100, 0, 1),
          window: 0
        }).returning()

        const current = Current.of({
          digest,
          id: client.id,
          content: new Set(),
          scopes,
          discovery: "direct",
          principal: { owner: account, apps: [app], fresh: false, trace: randomUUID() }
        })

        const [tool] = yield* Installed.visibleTo(current)
        const call = yield* Installed.invoke(tool, { title: "Plan" }, () => undefined).pipe(
          Effect.provideService(Current, current),
          Effect.withTracer(tracer),
          Effect.forkChild
        )

        // Real I/O runs between the virtual clock steps, so each wait starts before the clock passes it.
        const step = Effect.andThen(TestClock.adjust("100 millis"), TestClock.withLive(Effect.sleep("30 millis")))

        yield* Effect.repeat(step, { times: 19 })

        yield* db.update(runs).set({ status: "completed", output: { id: "note-1" } }).where(eq(runs.app, app))

        yield* Effect.repeat(step, { times: 50, until: () => call.pollUnsafe() !== undefined })

        assert.deepStrictEqual(yield* Fiber.join(call), { id: "note-1" })
        assert.isAtMost(spans.filter((name) => name === "Jobs.inspect").length, 5)
      }).pipe(Effect.provide(Wakeups.layer.pipe(Layer.provideMerge(runtime))))
    }))
})
