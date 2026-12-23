import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { invitations } from "@envoyos/identity/access/Schema"
import { challenges as passkeyChallenges } from "@envoyos/identity/passkeys/Schema"
import { pruneExpired as pruneIdentity } from "@envoyos/identity/Retention"
import { flows, vault } from "@envoyos/identity/Schema"
import { pruneExecutions, pruneSetups } from "@envoyos/integrations/Retention"
import { bindings, connections, executions, setups } from "@envoyos/integrations/Schema"
import { pruneDeliveries, pruneReceipts as pruneWebhookReceipts } from "@envoyos/integrations/webhooks/Retention"
import {
  attempts as webhookAttempts,
  deliveries as webhookDeliveries,
  endpoints,
  receipts as webhookReceipts
} from "@envoyos/integrations/webhooks/Schema"
import { idleLifetime } from "@envoyos/mcp/OAuth"
import { pruneExpired as pruneMcp, pruneInvocations } from "@envoyos/mcp/Retention"
import { clients, invocations, programs, refreshTokens, requests, sessions } from "@envoyos/mcp/Schema"
import * as Channels from "@envoyos/notifications/Channels"
import {
  pruneExpired as pruneNotifications,
  pruneOccurrences,
  pruneReceipts,
  pruneUpdates
} from "@envoyos/notifications/Retention"
import {
  challenges,
  channels,
  deliveries,
  inbox,
  interactions,
  occurrences,
  receipts,
  telegramCodes,
  telegramLinks,
  updates
} from "@envoyos/notifications/Schema"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { OwnerId, ShareId } from "@envoyos/sdk/Identifiers"
import { pruneSessions } from "@envoyos/sharing/Retention"
import { shares, shareSessions } from "@envoyos/sharing/Schema"
import { and, eq, inArray } from "drizzle-orm"
import { ConfigProvider, Effect, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { pruneLimits } from "../../src/platform/ratelimit/Retention.ts"
import { limits } from "../../src/platform/ratelimit/Schema.ts"
import { asRequest } from "../fixtures/Request.ts"
import { botApp } from "../fixtures/Telegram.ts"
import { Postgres } from "../setup/Postgres.ts"

const day = 86400000

const now = Date.UTC(2027, 0, 1)

const activity = now - 30 * day

const expiry = now - day

const secret = Effect.fnUntraced(function*(owner: OwnerId) {
  const db = yield* Database
  const id = randomUUID()

  yield* db.insert(vault).values({
    id,
    owner,
    service: "notifications",
    purpose: "test",
    version: "v1",
    ciphertext: "x"
  })

  return id
})

const connection = Effect.fnUntraced(function*(owner: OwnerId) {
  const db = yield* Database

  const [account] = yield* db.insert(connections).values({
    owner,
    provider: "posthog",
    origin: "https://posthog.example.com",
    subject: randomUUID(),
    label: "Metrics",
    credential: yield* secret(owner),
    scopes: []
  }).returning()

  return account
})

const ids = <T extends { id: string }>(rows: ReadonlyArray<T>) => rows.map((row) => row.id).sort()

layer(Postgres.layer, { timeout: "90 seconds" })("Retention of connections and notifications", (it) => {
  it.effect("prunes finished executions and keeps unfinished and unreconciled ones", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const owner = OwnerId.make(randomUUID())
        const account = yield* connection(owner)
        const [binding] = yield* db.insert(bindings).values({
          owner,
          app: "alpha",
          slot: randomUUID(),
          environment: "development",
          connection: account.id,
          connectionRevision: account.revision,
          kind: "project",
          target: "1"
        }).returning()

        const receipt = (state: typeof executions.$inferInsert.state, updated: number) => ({
          owner,
          app: "alpha",
          binding: binding.id,
          revision: 1,
          connection: account.id,
          target: "1",
          operation: "read",
          key: randomUUID(),
          digest: "digest",
          state,
          source: "app" as const,
          started: updated,
          updated,
          trace: randomUUID()
        })

        const [, pending, unknown, recent] = yield* db.insert(executions).values([
          receipt("completed", activity - 1),
          receipt("pending", activity - 1),
          receipt("unknown", activity - 1),
          receipt("failed", activity + 1)
        ]).returning()

        assert.strictEqual(yield* pruneExecutions(activity, 500), 1)
        assert.deepStrictEqual(
          ids(yield* db.select().from(executions).where(eq(executions.owner, owner))),
          ids([pending, unknown, recent])
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes setup tickets a day after they expire", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const app = botApp("setups")
        const owner = OwnerId.make(randomUUID())

        yield* db.insert(installations).values(app)

        const ticket = (expires: number) => ({ owner, app: app.id, revision: 1, slot: "crm", expires })
        const [, live] = yield* db.insert(setups).values([ticket(expiry - 1), ticket(expiry + 1)]).returning()

        assert.strictEqual(yield* pruneSetups(expiry, 500), 1)
        assert.deepStrictEqual(ids(yield* db.select().from(setups).where(eq(setups.owner, owner))), [live.id])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes webhook receipts after the activity window", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const owner = OwnerId.make(randomUUID())
        const account = yield* connection(owner)
        const [endpoint] = yield* db.insert(endpoints).values({
          owner,
          label: "Calendar",
          provider: "posthog",
          connection: account.id,
          events: ["calendar.changed"],
          credential: yield* secret(owner),
          since: 0
        }).returning()

        const receipt = (received: number) => ({
          endpoint: endpoint.id,
          provider: "posthog" as const,
          connection: account.id,
          delivery: randomUUID(),
          kind: "calendar.changed",
          digest: "digest",
          received
        })
        const [, recent] = yield* db.insert(webhookReceipts).values([receipt(activity - 1), receipt(activity + 1)])
          .returning()

        assert.strictEqual(yield* pruneWebhookReceipts(activity, 500), 1)
        assert.deepStrictEqual(
          ids(yield* db.select().from(webhookReceipts).where(eq(webhookReceipts.endpoint, endpoint.id))),
          [recent.id]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes terminal webhook deliveries and their attempts", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const owner = OwnerId.make(randomUUID())
        const [endpoint] = yield* db.insert(endpoints).values({
          owner,
          label: "Relay",
          destination: "https://relay.example.test/hook",
          events: ["note.created"],
          credential: yield* secret(owner),
          since: 0
        }).returning()

        const delivery = (state: typeof webhookDeliveries.$inferInsert.state, created: number) => ({
          event: randomUUID(),
          endpoint: endpoint.id,
          body: "{}",
          state,
          created,
          due: created
        })
        const [accepted, retrying, recent] = yield* db.insert(webhookDeliveries).values([
          delivery("accepted", activity - 1),
          delivery("retry", activity - 1),
          delivery("failed", activity + 1)
        ]).returning()

        yield* db.insert(webhookAttempts).values([accepted, retrying].map((row) => ({
          delivery: row.id,
          generation: 0,
          version: 1,
          started: activity - 1,
          outcome: row.state === "accepted" ? "accepted" as const : "retry" as const
        })))

        assert.strictEqual(yield* pruneDeliveries(activity, 500), 1)
        assert.deepStrictEqual(
          ids(yield* db.select().from(webhookDeliveries).where(eq(webhookDeliveries.endpoint, endpoint.id))),
          ids([retrying, recent])
        )
        assert.deepStrictEqual(
          (yield* db.select().from(webhookAttempts).where(
            inArray(webhookAttempts.delivery, [accepted.id, retrying.id])
          )).map((row) => row.delivery),
          [retrying.id]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes notification history and keeps occurrences with a pending delivery", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const owner = OwnerId.make(randomUUID())
        const [channel] = yield* db.insert(channels).values({
          owner,
          kind: "email",
          label: "Mail",
          credential: yield* secret(owner),
          fingerprint: randomUUID(),
          verified: 0,
          created: 0
        }).returning()
        const content = {
          app: "alpha",
          category: "test",
          title: "T",
          summary: "S",
          urgency: "normal",
          dedupe: "d"
        } as const
        const [item] = yield* db.insert(inbox).values({
          owner,
          app: "alpha",
          category: "test",
          groupKey: "g",
          content,
          updated: 0
        }).returning()

        const occurrence = (at: number) => ({ owner, app: "alpha", dedupe: randomUUID(), item: item.id, at, content })
        const [sent, waiting] = yield* db.insert(occurrences).values([
          occurrence(activity - 1),
          occurrence(activity - 1)
        ])
          .returning()

        const [finished, sending] = yield* db.insert(receipts).values([
          {
            batch: randomUUID(),
            channel: channel.id,
            started: 0,
            finished: activity - 1,
            outcome: "accepted",
            total: 1
          },
          { batch: randomUUID(), channel: channel.id, started: 0, outcome: "sending", total: 1 }
        ]).returning()

        yield* db.insert(deliveries).values([
          { occurrence: sent.id, channel: channel.id, state: "accepted", due: 0, updated: 0, batch: finished.batch },
          { occurrence: waiting.id, channel: channel.id, state: "pending", due: now, updated: 0, batch: sending.batch }
        ])

        assert.strictEqual(yield* pruneReceipts(activity, 500), 1)
        assert.deepStrictEqual(
          (yield* db.select().from(receipts).where(eq(receipts.channel, channel.id))).map((row) => row.batch),
          [sending.batch]
        )

        assert.strictEqual(yield* pruneOccurrences(activity, 500), 1)
        assert.deepStrictEqual(ids(yield* db.select().from(occurrences).where(eq(occurrences.item, item.id))), [
          waiting.id
        ])
        assert.deepStrictEqual(
          (yield* db.select().from(deliveries).where(eq(deliveries.channel, channel.id))).map((row) => row.occurrence),
          [waiting.id]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes expired Telegram proofs and guest challenges with their secret", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const app = botApp("replies")
        const [stale, live] = [OwnerId.make(randomUUID()), OwnerId.make(randomUUID())]

        yield* db.insert(installations).values(app)

        const [link] = yield* db.insert(telegramLinks).values({
          owner: stale,
          chatId: randomUUID(),
          telegramUserId: "1",
          linkedAt: 0
        }).returning()
        const reply = (expires: number) => ({
          hash: randomUUID(),
          link: link.id,
          app: app.id,
          revision: 1,
          command: "create",
          dedupe: "d",
          expires
        })
        const [, pendingReply] = yield* db.insert(interactions).values([reply(expiry - 1), reply(expiry + 1)])
          .returning()

        yield* db.insert(telegramCodes).values([
          { owner: stale, hash: randomUUID(), expires: expiry - 1 },
          { owner: live, hash: randomUUID(), expires: expiry + 1 }
        ])

        const invitation = (redeemUntil: number) => ({
          id: randomUUID(),
          owner: stale,
          label: "Guest",
          app: "alpha",
          role: "reader" as const,
          workspace: "demo",
          redeemUntil,
          expires: now + day
        })
        const [closed, open] = yield* db.insert(invitations).values([invitation(expiry - 1), invitation(expiry + 1)])
          .returning()
        const address = yield* secret(stale)

        yield* db.insert(challenges).values([
          { invitation: closed.id, destination: address, link: randomUUID(), expires: 0, delivery: "accepted" },
          {
            invitation: open.id,
            destination: yield* secret(stale),
            link: randomUUID(),
            expires: 0,
            delivery: "accepted"
          }
        ])

        assert.strictEqual(yield* pruneNotifications(expiry, 500), 3)
        assert.deepStrictEqual(
          (yield* db.select().from(interactions).where(eq(interactions.link, link.id))).map((row) => row.hash),
          [pendingReply.hash]
        )
        assert.deepStrictEqual(
          (yield* db.select().from(telegramCodes).where(inArray(telegramCodes.owner, [stale, live]))).map((row) =>
            row.owner
          ),
          [live]
        )
        assert.deepStrictEqual(
          (yield* db.select().from(challenges).where(inArray(challenges.invitation, [closed.id, open.id]))).map((row) =>
            row.invitation
          ),
          [open.id]
        )
        assert.isEmpty(yield* db.select().from(vault).where(eq(vault.id, address)))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes Telegram update IDs after the redelivery window", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const before = now - 2 * day
        const [old, recent] = [randomUUID(), randomUUID()]

        yield* db.insert(updates).values([{ id: old, at: before - 1 }, { id: recent, at: before + 1 }])

        assert.strictEqual(yield* pruneUpdates(before, 500), 1)
        assert.deepStrictEqual(
          (yield* db.select().from(updates).where(inArray(updates.id, [old, recent]))).map((row) => row.id),
          [recent]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes MCP activity and expired authorization state but keeps a live grant's spent token", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const owner = OwnerId.make(randomUUID())
        const client = (expires: number) => ({
          owner,
          name: "Desktop",
          scopes: [],
          discovery: "direct" as const,
          audience: "https://api.os.localhost/mcp",
          clientId: "envoyos-desktop",
          redirect: "http://127.0.0.1:9123/callback",
          ongoing: true,
          challenge: randomUUID(),
          created: 0,
          expires,
          window: 0
        })
        const [ended, current] = yield* db.insert(clients).values([client(expiry - 1), client(now + day)]).returning()

        const invocation = (started: number) => ({
          client: current.id,
          operation: "read",
          state: "completed",
          trace: randomUUID(),
          started
        })
        const [, recentCall] = yield* db.insert(invocations).values([
          invocation(activity - 1),
          invocation(activity + 1)
        ])
          .returning()

        assert.strictEqual(yield* pruneInvocations(activity, 500), 1)
        assert.deepStrictEqual(
          ids(yield* db.select().from(invocations).where(eq(invocations.client, current.id))),
          [recentCall.id]
        )

        const request = (expires: number) => ({
          digest: randomUUID(),
          audience: "https://api.os.localhost/mcp",
          clientId: "envoyos-desktop",
          name: "Desktop",
          redirect: "http://127.0.0.1:9123/callback",
          challenge: "c",
          expires
        })
        const [, pendingRequest] = yield* db.insert(requests).values([request(expiry - 1), request(expiry + 1)])
          .returning()
        const session = (expires: number) => ({ digest: randomUUID(), client: current.id, started: 0, expires })
        const [, openSession] = yield* db.insert(sessions).values([session(expiry - 1), session(expiry + 1)])
          .returning()
        const [deadToken, spentToken, staleToken] = [randomUUID(), randomUUID(), randomUUID()]

        // A token spent more than one idle lifetime ago goes even while its grant lives.
        yield* db.insert(refreshTokens).values([
          { digest: deadToken, client: ended.id },
          { digest: spentToken, client: current.id, spent: true, spentAt: expiry - 1 },
          { digest: staleToken, client: current.id, spent: true, spentAt: expiry - idleLifetime - 1 }
        ])

        const [oldProgram, liveProgram] = [randomUUID(), randomUUID()]

        yield* db.insert(programs).values([
          { key: oldProgram, digest: "d", expires: expiry - 1 },
          { key: liveProgram, digest: "d", expires: expiry + 1 }
        ])

        assert.strictEqual(yield* pruneMcp(expiry, 500), 5)
        assert.deepStrictEqual(
          (yield* db.select().from(requests).where(eq(requests.clientId, "envoyos-desktop"))).map((row) => row.digest),
          [pendingRequest.digest]
        )
        assert.deepStrictEqual(ids(yield* db.select().from(sessions).where(eq(sessions.client, current.id))), [
          openSession.id
        ])
        assert.deepStrictEqual(
          (yield* db.select().from(refreshTokens).where(
            inArray(refreshTokens.digest, [deadToken, spentToken, staleToken])
          )).map((
            row
          ) => row.digest),
          [spentToken]
        )
        assert.deepStrictEqual(
          (yield* db.select().from(programs).where(inArray(programs.key, [oldProgram, liveProgram]))).map((row) =>
            row.key
          ),
          [liveProgram]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes expired sign-in proofs, limit windows and share sessions", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const [oldChallenge, liveChallenge, oldCode, liveCode] = [
          randomUUID(),
          randomUUID(),
          randomUUID(),
          randomUUID()
        ]

        yield* db.insert(passkeyChallenges).values([
          { challenge: oldChallenge, mode: "login", expiresAt: expiry - 1 },
          { challenge: liveChallenge, mode: "login", expiresAt: expiry + 1 }
        ])

        const code = (state: string, expires: number) => ({
          state,
          app: "alpha",
          seed: "s",
          callback: "https://alpha.os.localhost/callback",
          challenge: "c",
          expires
        })

        yield* db.insert(flows).values([code(oldCode, expiry - 1), code(liveCode, expiry + 1)])

        assert.strictEqual(yield* pruneIdentity(expiry, 500), 2)
        assert.deepStrictEqual(
          (yield* db.select().from(passkeyChallenges).where(
            inArray(passkeyChallenges.challenge, [oldChallenge, liveChallenge])
          )).map((row) => row.challenge),
          [liveChallenge]
        )
        assert.deepStrictEqual(
          (yield* db.select().from(flows).where(inArray(flows.state, [oldCode, liveCode]))).map((row) => row.state),
          [liveCode]
        )

        const [closedBucket, openBucket] = [randomUUID(), randomUUID()]

        yield* db.insert(limits).values([
          { bucket: closedBucket, until: expiry - 1, used: 1 },
          { bucket: openBucket, until: expiry + 1, used: 1 }
        ])

        assert.strictEqual(yield* pruneLimits(expiry, 500), 1)
        assert.deepStrictEqual(
          (yield* db.select().from(limits).where(inArray(limits.bucket, [closedBucket, openBucket]))).map((row) =>
            row.bucket
          ),
          [openBucket]
        )

        const [share] = yield* db.insert(shares).values({
          id: ShareId.make(randomUUID()),
          app: "alpha",
          resourceId: randomUUID(),
          version: "1",
          audience: "link",
          actions: ["preview"],
          expiresAt: now + day
        }).returning()
        const [oldSession, liveSession] = [randomUUID(), randomUUID()]

        yield* db.insert(shareSessions).values([
          { digest: oldSession, shareId: share.id, expiresAt: expiry - 1, deadline: expiry - 1 },
          { digest: liveSession, shareId: share.id, expiresAt: expiry + 1, deadline: expiry + 1 }
        ])

        assert.strictEqual(yield* pruneSessions(expiry, 500), 1)
        assert.deepStrictEqual(
          (yield* db.select().from(shareSessions).where(eq(shareSessions.shareId, share.id))).map((row) => row.digest),
          [liveSession]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("keeps a disabled channel without its secret and points a Telegram channel at its link", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const owner = OwnerId.make(randomUUID())
      const actor = { kind: "owner", id: owner, fresh: true } as const
      const telegram = ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEGRAM_BOT_TOKEN: "123:test" }))

      yield* Effect.gen(function*() {
        const db = yield* Database
        const credential = yield* secret(owner)
        const [push] = yield* db.insert(channels).values({
          owner,
          kind: "push",
          label: "Browser",
          credential,
          fingerprint: randomUUID(),
          verified: now,
          created: now
        }).returning()

        yield* db.transaction((tx) =>
          Channels.disable(push.id).pipe(
            asRequest({ tx, actor, apps: [], origin: "https://os.localhost", now, traceId: randomUUID() })
          )
        )

        const [disabled] = yield* db.select().from(channels).where(eq(channels.id, push.id))
        assert.strictEqual(disabled.disabled, now)
        assert.isNull(disabled.credential)
        assert.isEmpty(yield* db.select().from(vault).where(eq(vault.id, credential)))

        const invite = yield* Pairing.invite(owner).pipe(
          Effect.provideService(TelegramConfig, {
            token: Redacted.make("123:test"),
            username: "test_bot",
            environment: "production",
            webhookSecret: undefined
          })
        )
        const code = new URL(invite!.url).searchParams.get("start")!
        assert.strictEqual(yield* Pairing.redeem(code, { chatId: "42", telegramUserId: "42", name: null }), "linked")

        const [link] = yield* db.select().from(telegramLinks).where(eq(telegramLinks.owner, owner))
        const [paired] = yield* db.select().from(channels).where(
          and(eq(channels.owner, owner), eq(channels.kind, "telegram"))
        )
        assert.strictEqual(paired.link, link.id)
        assert.isNull(paired.credential)

        yield* Pairing.unlink(owner)

        const [unlinked] = yield* db.select().from(channels).where(eq(channels.id, paired.id))
        assert.isNotNull(unlinked.disabled)
        assert.isNull(unlinked.link)
      }).pipe(Effect.provide([runtime, telegram]))
    }))
})
