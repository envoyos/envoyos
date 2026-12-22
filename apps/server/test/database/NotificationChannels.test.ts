import { assert, layer } from "@effect/vitest"
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Channels from "@envoyos/notifications/Channels"
import { invite, verifyInvite } from "@envoyos/notifications/Invitations"
import { deliver } from "@envoyos/notifications/Transport"
import { expectFailure } from "@envoyos/testing/Failures"
import { sql } from "drizzle-orm"
import { Effect, Fiber } from "effect"
import { FetchHttpClient } from "effect/http"

import { call, origin } from "../fixtures/NotificationOwner.ts"
import { receiver } from "../fixtures/NotificationReceiver.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Notification channels", (it) => {
  it.effect("routes email and verified phone destinations through separate transports", () =>
    Effect.gen(function*() {
      const { forward, token, calls, mail } = yield* receiver
      const provider = {
        EMAIL_PROVIDER: "postmark",
        POSTMARK_TOKEN: token,
        EMAIL_FROM: "owner@example.com",
        SMS_PROVIDER: "twilio",
        TWILIO_SID: "AC123",
        TWILIO_TOKEN: token,
        TWILIO_FROM: "+15555550101"
      }
      const sent = yield* Effect.all([
        deliver({ kind: "email", address: "guest@example.com" }, { text: "notice" }, "1"),
        deliver({ kind: "sms", phone: "+15555550102" }, { text: "notice" }, "2")
      ]).pipe(Effect.provideService(FetchHttpClient.Fetch, forward), Effect.provide(configured(provider)))
      assert.deepStrictEqual(sent.map((s) => s.outcome), ["accepted", "accepted"])
      const disabled = yield* deliver({ kind: "email", address: "guest@example.com" }, { text: "notice" }, "3").pipe(
        Effect.provideService(FetchHttpClient.Fetch, forward),
        Effect.provide(configured({
          EMAIL_PROVIDER: "off",
          EMAIL_FROM: "owner@example.com",
          RESEND_API_KEY: token
        }))
      )
      assert.strictEqual(disabled.outcome, "failed")
      assert.lengthOf(mail, 1)
      assert.include(mail[0], "\"To\":\"guest@example.com\"")
      assert.strictEqual(new URLSearchParams(calls[0]).get("To"), "+15555550102")
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("sends verification messages only after their records commit and frees the slot after a refusal", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { forward, mail, services } = yield* receiver

      yield* Effect.gen(function*() {
        const db = yield* Database
        const registered = (tx: Transaction, address: string) =>
          Channels.register({ label: "Mail", destination: { kind: "email", address } }, origin).pipe(
            asRequest(call(tx))
          )

        yield* db.transaction((tx) =>
          registered(tx, "rolled-back@example.com").pipe(Effect.andThen(Effect.fail({ _tag: "RolledBack" } as const)))
        ).pipe(expectFailure({ _tag: "RolledBack" }))

        assert.lengthOf(mail, 0)

        let reached = () => {}
        let release = () => {}
        const arrived = new Promise<void>((resolve) => {
          reached = resolve
        })
        const held = new Promise<void>((resolve) => {
          release = resolve
        })
        const gated: typeof fetch = (url, init) => {
          reached()
          return held.then(() => forward(url, init))
        }

        const sending = yield* db.transaction((tx) => registered(tx, "slow@example.com")).pipe(
          Effect.flatten,
          Effect.provideService(FetchHttpClient.Fetch, gated),
          Effect.forkChild
        )
        yield* Effect.promise(() => arrived)
        const idle = yield* db.select({ count: sql<number>`count(*)::int` }).from(sql`pg_stat_activity`).where(
          sql`datname = current_database() and state like 'idle in transaction%'`
        )
        release()

        assert.deepStrictEqual(idle, [{ count: 0 }])
        assert.strictEqual((yield* Fiber.join(sending)).verification, "accepted")

        const bounced = yield* db.transaction((tx) =>
          invite({
            email: "bounce@example.com",
            app: "alpha",
            role: "reader",
            label: "Reader",
            days: 1,
            redeemHours: 1
          }).pipe(asRequest(call(tx)))
        ).pipe(Effect.flatten)
        const link = mail.at(-1)?.match(/\/auth#invite=([\w-]{43})/)?.[1] ?? ""
        const ask = db.transaction((tx) => verifyInvite({ link }).pipe(asRequest({ ...call(tx), actor: undefined })))
          .pipe(
            Effect.flatten
          )

        assert.strictEqual(bounced.delivery, "rejected")
        assert.deepStrictEqual(yield* ask, { delivery: "rejected" })
        assert.deepStrictEqual(yield* ask, { delivery: "rejected" })
      }).pipe(Effect.provide([runtime, services]))
    }))
})
