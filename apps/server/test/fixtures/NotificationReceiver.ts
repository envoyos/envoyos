/**
 * Local HTTP destinations for notification transport and Telegram webhook tests.
 * @stability unstable
 * @since 0.0.1
 */
import { secretHex } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { platformWebhook } from "@envoyos/notifications/Bot"
import { NotificationsConfig } from "@envoyos/notifications/NotificationsConfig"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { ConfigProvider, Effect, FileSystem, Layer, type Schema } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { createECDH, randomBytes } from "node:crypto"
import { createServer } from "node:http"

import { configs } from "./ServerServices.ts"

const secrets = Credentials.layer.pipe(Layer.provide([
  FetchHttpClient.layer,
  ConfigProvider.layer(ConfigProvider.fromUnknown({ VAULT_FILE: "key" })),
  FileSystem.layerNoop({
    readFileString: () => Effect.succeed(JSON.stringify({
      current: "current",
      keys: { current: secretHex() }
    }))
  })
]))

/** @internal */
export const receiver = Effect.gen(function*() {
  const calls = new Array<string>()
  const mail = new Array<string>()
  const telegram = new Array<string>()
  const push = new Array<string>()
  const pushHeaders = new Array<{ readonly ttl: unknown; readonly urgency: unknown }>()
  const keys = createECDH("prime256v1")
  const publicKey = keys.generateKeys().toString("base64url")
  const token = randomBytes(12).toString("hex")

  const server = createServer((request, response) => {
    const bytes = new Array<Buffer>()

    request.on("data", (chunk: Buffer) => bytes.push(chunk))
    request.on("end", () => {
      const body = Buffer.concat(bytes).toString()

      if (request.url === "/answerCallbackQuery") {
        response.end(JSON.stringify({ ok: true, result: true }))
        return
      }
      if (request.url === "/getMe") {
        response.end(JSON.stringify({ ok: true, result: { username: "test_bot", id: 123 } }))
        return
      }
      if (request.url === "/api.telegram.org" && !body.includes("new notification")) {
        if (body.includes("inline_keyboard")) telegram.push(body)
        response.end(
          JSON.stringify({ ok: true, result: { message_id: 77, date: 1777102000, chat: { id: 617, type: "private" } } })
        )
        return
      }
      if (request.url === "/setWebhook" || request.url === "/setMyCommands") {
        calls.push(request.url.slice(1))
        response.end(JSON.stringify({ ok: true, result: true }))
        return
      }
      if (request.url === "/api.resend.com" && request.headers.authorization === "Bearer " + token) {
        mail.push(body)
        response.statusCode = body.includes("bounce@example.com") ? 422 : 202
      } else if (request.url === "/api.postmarkapp.com" && request.headers["x-postmark-server-token"] === token) {
        mail.push(body)
      } else if (
        request.url === "/api.twilio.com" &&
        request.headers.authorization === "Basic " + Buffer.from("AC123:" + token).toString("base64")
      ) {
        calls.push(body)
      } else if (request.url === "/api.telegram.org") {
        telegram.push(body)
        response.statusCode = 502
      } else if (request.url === "/fcm.googleapis.com" && request.headers.authorization?.startsWith("vapid ")) {
        push.push(body)
        pushHeaders.push({ ttl: request.headers.ttl, urgency: request.headers.urgency })
        response.statusCode = 410
      } else response.statusCode = 403

      response.end("{}")
    })
  })

  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      server.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () =>
      Effect.sync(() => {
        server.closeAllConnections()
        server.close()
      })
  )

  const address = server.address()

  if (!address || typeof address === "string") return yield* Effect.die("No mail receiver port")

  const forward: typeof fetch = (url, init) => {
    const { hostname, pathname } = new URL(String(url))
    const method = pathname.split("/").at(-1)
    const endpoint = hostname === "api.telegram.org" &&
        (method === "setWebhook" || method === "setMyCommands" || method === "getMe" ||
          method === "answerCallbackQuery")
      ? method
      : hostname
    return fetch("http://127.0.0.1:" + address.port + "/" + endpoint, init)
  }

  const settings = ConfigProvider.fromUnknown({
    RESEND_API_KEY: token,
    EMAIL_FROM: "owner@example.com",
    TELEGRAM_BOT_TOKEN: "123:" + token,
    VAPID_SUBJECT: "mailto:owner@example.com",
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: Buffer.from(keys.getPrivateKey("hex").padStart(64, "0"), "hex").toString("base64url")
  })

  const services = Layer.mergeAll(
    secrets,
    ConfigProvider.layer(settings),
    Layer.fresh(configs).pipe(Layer.provide(ConfigProvider.layer(settings))),
    Layer.succeed(FetchHttpClient.Fetch, forward)
  )

  return { calls, forward, mail, telegram, push, pushHeaders, services, token }
})

/** @internal */
export const webhook = Effect.fnUntraced(
  function*(db: Database["Service"], forward: typeof fetch, environment: string, secret: string) {
    const origin = "https://api.example.com"
    const path = "/integrations/telegram/updates"
    const routes = platformWebhook(origin).pipe(
      Layer.provide([FetchHttpClient.layer, NotificationsConfig.layer, TelegramConfig.layer]),
      Layer.provide([
        Layer.succeed(Database, db),
        Layer.succeed(FetchHttpClient.Fetch, forward),
        ConfigProvider.layer(ConfigProvider.fromUnknown({
          ENVIRONMENT: environment,
          TELEGRAM_BOT_TOKEN: "123:" + secret,
          TELEGRAM_WEBHOOK_SECRET: secret
        }))
      ])
    )
    const app = HttpRouter.toWebHandler(routes, { disableLogger: true })
    const request = (token: string, body: Schema.Json = {}) =>
      Effect.promise(() =>
        app.handler(
          new Request(origin + path, {
            method: "POST",
            body: JSON.stringify(body),
            headers: { "X-Telegram-Bot-Api-Secret-Token": token }
          })
        )
      )
    yield* Effect.addFinalizer(() => Effect.promise(() => app.dispose()))
    return request
  }
)
