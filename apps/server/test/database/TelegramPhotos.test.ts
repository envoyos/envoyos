import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { readPhoto } from "@envoyos/notifications/telegram/Photo"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { linkStatus, route } from "@envoyos/notifications/TelegramCommands"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { Command } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { exchange } from "@envoyos/workflows/Leases"
import { Effect, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import * as Redacted from "effect/Redacted"
import { randomUUID } from "node:crypto"

import { origin, owned } from "../fixtures/NotificationOwner.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { botApp } from "../fixtures/Telegram.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Telegram photos", (it) => {
  it.effect("a photo belongs to its linked worker lease and the file identifier stays with the issuer", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { db, owner: account } = yield* owned
        const token = randomUUID()
        const app = { ...botApp("albums"), credential: sha256Base64Url(token) }
        yield* db.insert(installations).values(app)
        const invite = yield* Pairing.invite(account).pipe(
          Effect.provideService(TelegramConfig, {
            token: Redacted.make("333:test"),
            username: "albums_test",
            environment: "production",
            webhookSecret: undefined
          })
        )
        yield* Pairing.redeem(new URL(invite!.url).searchParams.get("start")!, {
          chatId: "333",
          telegramUserId: "333",
          name: null
        })
        const send = (update_id: number, file_size: number) => route({
          chat: "333",
          user: "333",
          text: "/app albums create file",
          raw: { update_id, message: { photo: [{ file_id: "private-file", width: 300, height: 300, file_size }] } }
        })
        assert.strictEqual(yield* send(201, 5000001), "invalid")
        assert.strictEqual(yield* send(202, 3), "queued")
        const worker = randomUUID()
        const poll = (wire: typeof Command.Encoded["operation"]) =>
          Effect.flatMap(
            Schema.decodeUnknownEffect(Command.fields.operation)(wire).pipe(Effect.orDie),
            (operation) =>
              db.transaction((tx) =>
                exchange(
                  token,
                  {
                    protocol: 1,
                    installation: app.id,
                    worker,
                    release: "1.0.0",
                    application: app.slug,
                    operation
                  },
                  () => Effect.succeed(false),
                  linkStatus
                ).pipe(asRequest({ tx, actor: undefined, origin, traceId: randomUUID(), now: 0, apps: [] }))
              )
          )
        const claim = yield* poll({ _tag: "Claim" })
        if (!claim || claim === true) return assert.fail("Expected claim")
        assert.strictEqual(claim.telegram?.photo, true)
        assert.notInclude(JSON.stringify(claim), "private-file")
        const request = {
          _tag: "Service" as const,
          id: claim.id,
          generation: claim.generation,
          capability: "telegram.commands" as const,
          resource: "photo",
          payload: null
        }
        assert.strictEqual(yield* poll(request), true)
        yield* Pairing.unlink(account)
        yield* poll(request).pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))
      }).pipe(
        Effect.provide([runtime, configured({ TELEGRAM_BOT_TOKEN: "333:test" })])
      )
    }))

  it.effect("returns only photo bytes and bounds the real stream even without a declared length", () =>
    Effect.gen(function*() {
      const fetchPhoto = (size: number) =>
        readPhoto("telegram-file").pipe(
          Effect.provide(
            configured({ TELEGRAM_BOT_TOKEN: "123:" + secretHex() })
          ),
          Effect.provideService(FetchHttpClient.Fetch, async (url, init) => {
            assert.strictEqual(init?.redirect, "manual")
            if (String(url).endsWith("/getFile")) {
              return Response.json({ ok: true, result: { file_path: "photos/image.jpg" } })
            }
            const image = new Response(new Uint8Array(size))
            Object.defineProperty(image, "url", { value: String(url) })
            return image
          })
        )
      assert.strictEqual(yield* fetchPhoto(3), "AAAA")
      assert.deepInclude(yield* Effect.flip(fetchPhoto(5000001)), { _tag: "TelegramError", reason: "PhotoUnavailable" })
    }).pipe(Effect.provide(FetchHttpClient.layer)))
})
