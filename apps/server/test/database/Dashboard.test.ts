import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { requests } from "@envoyos/ai/Schema"
import type { HomeSummary } from "@envoyos/api/Dashboard"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { guests, invitations } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { inbox } from "@envoyos/notifications/Schema"
import { GuestId, OwnerId } from "@envoyos/sdk/Identifiers"
import { overrides, revisions } from "@envoyos/settings/Schema"
import { Clock, ConfigProvider, Effect, Layer } from "effect"
import { HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { dashboardBootstrapRoutes } from "../../src/modules/system/Dashboard.ts"
import { overviewRoutes } from "../../src/modules/system/OverviewSummary.ts"
import { freshSignIn, memberSession, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { domain } from "../fixtures/Applications.ts"
import { Postgres } from "../setup/Postgres.ts"

const day = 86_400_000

layer(Postgres.layer, { timeout: "90 seconds" })("Console launch reads", (it) => {
  it.effect("answers each surface's first reads in its bootstrap and the overview's in two", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const config = yield* serverConfig.pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain, FIXTURES: "true" })))
      )
      const apps = config.apps.map((app) => app.id)
      const bootstrap = dashboardBootstrapRoutes(config)
      const overview = overviewRoutes(config)
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(bootstrap.group, overview.group)).pipe(
          Layer.provide([bootstrap.layer, overview.layer]),
          Layer.provide([memberSession(apps), ownerSession(apps), freshSignIn])
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(runtime))

      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
      const now = yield* Clock.currentTimeMillis
      const actor = OwnerId.make(randomUUID())

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        const token = randomUUID()

        yield* db.insert(owner).values({ id: actor })
        const [family] = yield* db.insert(families).values({
          subject: actor,
          digest: randomUUID(),
          kind: "owner",
          verified: now,
          expires: now + 600000
        }).returning()
        yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })
        const content = {
          app: "alpha",
          category: "test",
          title: "Hello",
          summary: "A test message",
          urgency: "normal",
          dedupe: "hello"
        } as const
        const message = { owner: actor, app: "alpha", category: "test", content, updated: now }
        yield* db.insert(inbox).values([
          { ...message, groupKey: "unread" },
          { ...message, groupKey: "read", read: now }
        ])
        const request = {
          owner: actor,
          trace: randomUUID(),
          app: "alpha",
          environment: "production",
          role: "draft",
          model: "small",
          provider: "ollama",
          profile: "local",
          revision: 1,
          mode: "text",
          attempt: 0,
          estimated: 100,
          reserved: 30,
          state: "completed"
        } as const
        yield* db.insert(requests).values([
          { ...request, key: "today", cost: 12, started: now },
          { ...request, key: "older", cost: 500, started: now - 40 * day }
        ])

        const headers = { host, cookie: appCookie("system") + "=" + token, "x-csrf": proof(token, "system") }
        const read = Effect.fnUntraced(function*(path: string) {
          const response = yield* client.execute(HttpClientRequest.get(path, { headers }))
          assert.strictEqual(response.status, 200)
          return (yield* response.json) as Record<string, unknown>
        })

        const launch = yield* read("/system/bootstrap/console")

        assert.deepStrictEqual(launch.shell, {
          unread: 1,
          providers: [],
          applications: config.apps.map((app) => JSON.parse(JSON.stringify(app))),
          installations: []
        })

        const home = yield* read("/system/bootstrap/home")

        assert.notProperty(home, "shell")
        const { apps: shown, inbox: messages } = home.desktop as typeof HomeSummary.Type
        assert.deepStrictEqual(shown.map(({ id }) => id), apps)
        assert.deepStrictEqual(messages.map(({ status }) => status).sort(), ["Read", "Unread"])

        // Home opens on the first-run setup until the owner leaves it.
        assert.notProperty(home, "setup")
        yield* db.insert(revisions).values({ owner: actor, key: "setup", revision: 1 })
        yield* db.insert(overrides).values({
          owner: actor,
          key: "setup",
          scope: "owner",
          target: "",
          version: 1,
          revision: 1,
          value: { open: true, dismissed: false, skipped: [], staged: [] }
        })
        assert.propertyVal(yield* read("/system/bootstrap/home"), "setup", true)
        assert.notProperty(yield* read("/system/bootstrap/console"), "setup")

        // No backup repository is configured, so the backup service has no readings yet.
        assert.deepStrictEqual(yield* read("/system/overview/summary"), { spend: 12, backups: {} })
        // The first sample is taken at startup, so a chart needs no open page to fill it.
        const trends = (yield* read("/system/overview/trends?since=5m")) as { latest: Record<string, number> }
        assert.isAbove(trends.latest.database_bytes, 0)
        assert.strictEqual(trends.latest.storage_bytes, 0)
      }).pipe(Effect.provide(server))
    }).pipe(Effect.scoped))

  it.effect("launches a guest into each configured app with its latest current grant", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const config = yield* serverConfig.pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain, FIXTURES: "true" })))
      )
      const apps = config.apps.map((app) => app.id)
      const bootstrap = dashboardBootstrapRoutes(config)
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(bootstrap.group)).pipe(
          Layer.provide(bootstrap.layer),
          Layer.provide([memberSession(apps), ownerSession(apps), freshSignIn])
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(runtime))

      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
      const now = yield* Clock.currentTimeMillis
      const host = OwnerId.make(randomUUID())
      const guest = GuestId.make(randomUUID())

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const address = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        const token = randomUUID()

        yield* db.insert(owner).values({ id: host }).onConflictDoNothing()
        yield* db.insert(guests).values({ id: guest })
        const [family] = yield* db.insert(families).values({
          subject: guest,
          digest: randomUUID(),
          kind: "guest",
          verified: now,
          expires: now + 600000
        }).returning()
        yield* db.insert(sessions).values({
          host: address,
          app: "system",
          digest: sha256Base64Url(token),
          family: family.id
        })
        const grant = (app: string, expires: number, confirmed = true) => ({
          id: randomUUID(),
          owner: host,
          label: app,
          app,
          role: "reader" as const,
          workspace: "demo",
          guestId: guest,
          redeemUntil: now,
          confirmed,
          expires
        })
        yield* db.insert(invitations).values([
          grant("alpha", now + day),
          grant("alpha", now + 2 * day),
          grant("beta", now - 1),
          grant(apps[2] ?? "beta", now + day, false)
        ])

        const headers = { host: address, cookie: appCookie("system") + "=" + token }
        const response = yield* client.execute(HttpClientRequest.get("/system/bootstrap/home", { headers }))
        const launch = (yield* response.json) as { guestApps: ReadonlyArray<{ id: string; expires: number }> }

        assert.deepStrictEqual(launch.guestApps.map(({ id, expires }) => [id, expires]), [["alpha", now + 2 * day]])
      }).pipe(Effect.provide(server))
    }).pipe(Effect.scoped))
})
