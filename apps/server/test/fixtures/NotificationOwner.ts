/**
 * A fresh owner, notification receiver and Telegram invitation for each notification case.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { channels, deliveries, telegramLinks, updates } from "@envoyos/notifications/Schema"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { Effect } from "effect"
import * as Redacted from "effect/Redacted"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { Postgres } from "../setup/Postgres.ts"
import { receiver } from "./NotificationReceiver.ts"
import { freshOwner } from "./Owner.ts"

/**
 * The workspace origin that notification links point to.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const origin = "https://os.localhost"

/**
 * The time most notification cases start at: 23:50 UTC on 31 October 2026.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const now = Date.UTC(2026, 9, 31, 23, 50)

const actor = { kind: "owner", id: OwnerId.make(randomUUID()), fresh: true } as const

/**
 * A request context in `tx` for alpha, acting as an owner who is not the case's owner.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const call = (tx: Transaction) => ({ tx, actor, apps: ["alpha"], origin, now, traceId: randomUUID() })

/**
 * Reads the 8-digit verification code from a delivered message.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const proof = (message: string) => message.match(/\b[0-9]{8}\b/)?.[0] ?? "missing"

const telegramConfig = {
  token: Redacted.make("123:test"),
  username: "test_bot",
  environment: "production",
  webhookSecret: undefined
} as const

/**
 * Runs `test` on the workspace database with a fresh notification receiver, the clock set to `time` first so the
 * connection pool starts on it.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const withReceiver = Effect.fnUntraced(function*<A, E, R>(
  time: number,
  test: (fixture: Effect.Success<typeof receiver>) => Effect.Effect<A, E, R>
) {
  yield* TestClock.setTime(time)
  const { runtime } = yield* Postgres
  const fixture = yield* receiver

  return yield* test(fixture).pipe(Effect.provide([runtime, fixture.services]))
})

/**
 * A fresh owner with no Telegram state left by earlier cases. Chat ids and update ids are unique across owners, and
 * the dispatcher sends every owner's due deliveries through this case's receiver.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const owned = Effect.gen(function*() {
  const db = yield* Database
  const { id, actor: ownerActor } = yield* freshOwner

  // A Telegram channel must keep its link unless it is disabled, as unlinking leaves it.
  yield* db.update(channels).set({ disabled: now }).where(and(eq(channels.kind, "telegram"), isNull(channels.disabled)))
  yield* db.delete(telegramLinks)
  yield* db.delete(updates)
  yield* db.update(deliveries).set({ state: "muted" }).where(inArray(deliveries.state, ["pending", "sending"]))

  const request = (tx: Transaction) => ({ tx, actor: ownerActor, apps: ["alpha"], origin, now, traceId: randomUUID() })

  return { db, owner: id, request }
})

/**
 * The owner, database and request context that `owned` returns.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export type Owned = Effect.Success<typeof owned>

/**
 * Invites `account` to link a Telegram chat and returns the start code.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const telegramCode = Effect.fnUntraced(function*(account: OwnerId) {
  const invitation = yield* Pairing.invite(account).pipe(Effect.provideService(TelegramConfig, telegramConfig))
  if (!invitation) return yield* Effect.die("Expected a Telegram invitation")

  return new URL(invitation.url).searchParams.get("start")!
})
