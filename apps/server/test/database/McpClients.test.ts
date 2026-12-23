import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { vault } from "@envoyos/identity/Schema"
import { bindings, connections } from "@envoyos/integrations/Schema"
import * as Clients from "@envoyos/mcp/Clients"
import { clients, grants, invocations, refreshTokens, sessions } from "@envoyos/mcp/Schema"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Effect } from "effect"
import { McpClient } from "effect/ai"
import { randomUUID } from "node:crypto"

import { asReportsClient, audience, operation, type Scenario, withReports } from "../fixtures/McpReports.ts"
import { Postgres } from "../setup/Postgres.ts"

// Binds target 22 to beta and describes a client with dynamic discovery granted the report on both apps.
const multiApp = Effect.fnUntraced(function*(scenario: Scenario) {
  const second = yield* scenario.bind("22", "beta")

  return {
    discovery: "dynamic" as const,
    ongoing: true,
    scopes: ["alpha", "beta"].map((app) => ({ app, resources: app === "beta", prompts: false })),
    grants: [
      { ...scenario.grant, app: "alpha" },
      { app: "beta", binding: second.id, revision: second.revision, target: second.target, operation }
    ]
  }
})

const unauthorized = (url: string, token: string) =>
  Effect.tryPromise(() => fetch(url, { headers: { authorization: "Bearer " + token } })).pipe(
    Effect.map((response) => response.status)
  )

layer(Postgres.layer, { timeout: "90 seconds" })("MCP clients", (it) => {
  it.effect("pages sessions and invocations 100 at a time, newest first", () =>
    Effect.flatMap(Postgres, ({ runtime }) =>
      Effect.gen(function*() {
        const db = yield* Database
        const owner = OwnerId.make(randomUUID())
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

        yield* db.insert(sessions).values(Array.from({ length: 150 }, (_, index) => ({
          digest: randomUUID(),
          client: client.id,
          started: index,
          expires: Date.UTC(2100, 0, 1)
        })))
        yield* db.insert(invocations).values(Array.from({ length: 150 }, (_, index) => ({
          client: client.id,
          operation: "access",
          state: "allowed",
          trace: "",
          started: index
        })))

        const sessionPage = yield* Clients.sessions(owner)
        const sessionRest = yield* Clients.sessions(owner, sessionPage.next ?? "")
        const historyPage = yield* Clients.history(owner)
        const historyRest = yield* Clients.history(owner, historyPage.next ?? "")

        for (const [page, rest] of [[sessionPage, sessionRest], [historyPage, historyRest]] as const) {
          assert.deepStrictEqual([page.items.length, rest.items.length, rest.next], [100, 50, null])
          assert.deepStrictEqual([page.items[0]?.started, rest.items.at(-1)?.started], [149, 0])
        }
        yield* Clients.sessions(OwnerId.make(randomUUID()), sessionPage.next ?? "").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
      }).pipe(Effect.provide(runtime))))

  it.effect("renews access in the same session and rejects the replaced access token", () =>
    withReports((scenario) =>
      asReportsClient(scenario, (issued, access) =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const uri = "workspace://reports/" + scenario.report.id
          yield* client.listTools()

          const renewed = yield* scenario.tokens(
            yield* scenario.post({ grant_type: "refresh_token", refresh_token: issued.refresh })
          )
          access.token = renewed.access_token

          assert.include(JSON.stringify(yield* client.readResource({ uri })), "11")
          assert.lengthOf((yield* Clients.sessions(scenario.owner.owner)).items, 1)
          assert.strictEqual(yield* unauthorized(scenario.url, issued.token), 401)
        }))
    ))

  it.effect("revokes a client's refresh and access tokens and records the denied access", () =>
    withReports((scenario) =>
      asReportsClient(scenario, (issued) =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          yield* client.listTools()

          yield* Clients.revoke(scenario.owner, issued.client.id, "client")

          assert.strictEqual(
            (yield* scenario.post({ grant_type: "refresh_token", refresh_token: issued.refresh })).status,
            400
          )
          const revoked = yield* client.readResource({ uri: "workspace://reports/" + scenario.report.id }).pipe(
            expectFailure({ _tag: "McpClientError" })
          )
          assert.containsSubset(revoked.reason, { _tag: "HttpError", status: 401 })
          assert.isTrue(
            (yield* Clients.history(scenario.owner.owner)).items.some((item) =>
              item.operation === "access" && item.state === "denied"
            )
          )
        }))
    ))

  it.effect("answers a refresh replayed within the grace window with the same pair, once", () =>
    withReports((scenario) =>
      Effect.gen(function*() {
        const workspace = yield* scenario.connect(yield* multiApp(scenario))
        const renew = { grant_type: "refresh_token", refresh_token: workspace.refresh }

        const rotated = yield* scenario.tokens(yield* scenario.post(renew))
        const replayed = yield* scenario.tokens(yield* scenario.post(renew))

        assert.notEqual(rotated.refresh_token, workspace.refresh)
        assert.deepEqual(replayed, rotated)
        assert.strictEqual((yield* scenario.post(renew)).status, 400)
        assert.strictEqual((yield* scenario.post({ ...renew, refresh_token: rotated.refresh_token })).status, 400)
        assert.isTrue(
          (yield* Clients.list(scenario.owner.owner)).find((client) => client.id === workspace.client.id)?.revoked
        )
      })
    ))

  it.effect("revokes the client when a spent refresh token is reused after the grace window", () =>
    withReports((scenario) =>
      Effect.gen(function*() {
        const db = yield* Database
        const workspace = yield* scenario.connect(yield* multiApp(scenario))
        const renew = { grant_type: "refresh_token", refresh_token: workspace.refresh }

        const rotated = yield* scenario.tokens(yield* scenario.post(renew))
        yield* db.update(refreshTokens).set({ replayExpires: 0 }).where(
          eq(refreshTokens.digest, sha256Base64Url(workspace.refresh))
        )

        assert.strictEqual((yield* scenario.post(renew)).status, 400)
        assert.strictEqual(yield* unauthorized(scenario.url, rotated.access_token), 401)
        assert.isTrue(
          (yield* Clients.list(scenario.owner.owner)).find((client) => client.id === workspace.client.id)?.revoked
        )
      })
    ))

  it.effect("revokes a client whose authorization code is replayed", () =>
    withReports((scenario) =>
      Effect.gen(function*() {
        const replayed = yield* scenario.connect(yield* multiApp(scenario))

        assert.strictEqual((yield* scenario.post(replayed.form)).status, 400)

        assert.strictEqual(yield* unauthorized(scenario.url, replayed.token), 401)
        assert.isTrue(
          (yield* Clients.list(scenario.owner.owner)).find((client) => client.id === replayed.client.id)?.revoked
        )
      })
    ))

  it.effect("lists the granted tools of every app in a multi-app client", () =>
    withReports((scenario) =>
      Effect.gen(function*() {
        const fresh = yield* scenario.connect(yield* multiApp(scenario))

        const tools = yield* Clients.tools(scenario.owner.owner, scenario.owner.apps, fresh.client.id)

        assert.sameMembers(tools.map((tool) => tool.app), ["alpha", "beta"])
      })
    ))

  it.effect("rejects a grant for an app outside the client's scopes", () =>
    withReports((scenario) =>
      Effect.gen(function*() {
        const multi = yield* multiApp(scenario)

        yield* scenario.connect({ ...multi, scopes: multi.scopes.slice(1) }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
        )
      })
    ))

  it.effect("denies a grant whose binding belongs to another app", () =>
    withReports((scenario) =>
      Effect.gen(function*() {
        const multi = yield* multiApp(scenario)

        yield* scenario.connect({
          ...multi,
          grants: multi.grants.map((grant) => ({ ...grant, app: grant.app === "alpha" ? "beta" : "alpha" }))
        }).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))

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
})
