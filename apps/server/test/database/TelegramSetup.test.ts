import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof as csrfProof } from "@envoyos/identity/Sessions"
import * as Channels from "@envoyos/notifications/Channels"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { verifyBot } from "@envoyos/notifications/telegram/Verification"
import { linkStatus } from "@envoyos/notifications/TelegramCommands"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { ConfigProvider, Deferred, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import * as Redacted from "effect/Redacted"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { notifications } from "../../src/modules/notifications/Http.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { now, origin, owned, telegramCode, withReceiver } from "../fixtures/NotificationOwner.ts"
import { receiver, webhook } from "../fixtures/NotificationReceiver.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Telegram setup", (it) => {
  it.effect("verifies the current Telegram callback and intended private chat without sending a message", () =>
    Effect.gen(function*() {
      const chat = { chatId: "617", telegramUserId: "617" }
      const check = (url: string, id: number, refused = false) =>
        verifyBot(origin, chat).pipe(
          Effect.provideService(TelegramConfig, {
            token: Redacted.make("123:test"),
            username: "test_bot",
            environment: "production",
            webhookSecret: undefined
          }),
          Effect.provideService(FetchHttpClient.Fetch, async (target) => {
            if (refused) return new Response("{}", { status: 401 })
            const method = String(target).split("/").at(-1)
            const result = method === "getMe"
              ? { id: 123, username: "test_bot", is_bot: true }
              : method === "getWebhookInfo"
              ? { url }
              : { id, type: "private" }
            return Response.json({ ok: true, result })
          }),
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ ENVIRONMENT: "production" })))
        )
      const url = origin + "/integrations/telegram/updates"
      assert.strictEqual(yield* check(url, 617), "ready")
      assert.strictEqual(yield* check(url, 617, true), "unavailable")
      assert.strictEqual(yield* check(url + "-old", 617), "callback")
      assert.strictEqual(yield* check(url, 618), "chat")
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("only production registers the authenticated Telegram endpoint", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const db = yield* Database.pipe(Effect.provide(runtime))
    const secret = secretHex()
    for (const environment of ["development", "production"]) {
      const { calls, forward } = yield* receiver
      const menu = yield* Deferred.make<void>()
      const request = yield* webhook(
        db,
        async (url, init) => {
          const response = await forward(url, init)
          if (String(url).endsWith("/setMyCommands")) Deferred.doneUnsafe(menu, Effect.void)
          return response
        },
        environment,
        secret
      )
      assert.strictEqual((yield* request("wrong")).status, environment === "production" ? 401 : 404)
      if (environment === "production") {
        assert.strictEqual((yield* request(secret)).status, 400)
        yield* Deferred.await(menu)
      }
      assert.sameMembers(calls, environment === "production" ? ["setWebhook", "setMyCommands"] : [])
    }
  }))
  it.effect("keeps the authenticated route available while Telegram registration is offline", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const db = yield* Database.pipe(Effect.provide(runtime))
      const secret = secretHex()
      const attempted = yield* Deferred.make<void>()
      const request = yield* webhook(
        db,
        async () => {
          Deferred.doneUnsafe(attempted, Effect.void)
          return new Response(null, { status: 503 })
        },
        "production",
        secret
      )
      assert.strictEqual((yield* request("wrong")).status, 401)
      yield* Deferred.await(attempted)
      assert.strictEqual((yield* request(secret)).status, 400)
    }))

  it.effect("links a Telegram chat only for the invited user and refuses a used code", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const { owner } = yield* owned
        const code = yield* telegramCode(owner)
        const sender = { chatId: "12345", telegramUserId: "12345", name: null }

        assert.strictEqual(yield* Pairing.redeem(code, { ...sender, telegramUserId: "other" }), "refused")
        assert.strictEqual(yield* Pairing.redeem(code, sender), "linked")
        assert.strictEqual(yield* Pairing.redeem(code, sender), "refused")
      })))

  it.effect("keeps a Telegram link across a token rotation and hides it from another bot", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const { db, owner } = yield* owned
        yield* Pairing.redeem(yield* telegramCode(owner), { chatId: "12345", telegramUserId: "12345", name: null })
        const withBot = (token: string) =>
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEGRAM_BOT_TOKEN: token })))

        assert.isNotNull(yield* db.transaction((tx) => linkStatus(tx, owner)).pipe(withBot("123:rotated")))
        assert.isNull(yield* db.transaction((tx) => linkStatus(tx, owner)).pipe(withBot("321:other")))
        const switched = yield* Channels.list(owner).pipe(withBot("321:other"))
        assert.isNull(switched.find((channel) => channel.kind === "telegram")?.verified)
      })))

  it.effect("asks a stale owner to sign in again before inviting a Telegram chat", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const routes = notifications([])
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(routes.group)).pipe(
          Layer.provide(routes.layer),
          Layer.provide([ownerSession([]), freshSignIn])
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(
        Layer.provide([
          TelegramConfig.layer,
          Credentials.optionalLayer.pipe(Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer]))
        ]),
        Layer.provideMerge(NodeHttpServer.layerTest),
        Layer.provideMerge(runtime)
      )

      yield* TestClock.setTime(now)

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        const token = randomUUID()
        const [family] = yield* db.insert(families).values({
          subject: randomUUID(),
          digest: randomUUID(),
          kind: "owner",
          verified: now - 3600000,
          expires: now + 600000
        }).returning()
        yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

        const response = yield* client.execute(HttpClientRequest.post("/system/notifications/telegram", {
          headers: {
            host,
            origin: "https://console.example.test",
            cookie: appCookie("system") + "=" + token,
            "x-csrf": csrfProof(token, "system")
          }
        }))

        assert.strictEqual(response.status, 403)
        assert.deepStrictEqual(yield* response.json, { _tag: "FreshSignInRequired" })
      }).pipe(Effect.provide(server))
    }).pipe(Effect.scoped))
})
