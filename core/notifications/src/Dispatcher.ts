/**
 * Lease notification batches and reconcile device receipts without retrying an uncertain send.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { invitations } from "@envoyos/identity/access/Schema"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { destination } from "@envoyos/protocol/Notifications"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { and, count, eq, gt, inArray, isNotNull, isNull, lte, min, sql } from "drizzle-orm"
import { Cause, Clock, Config, Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { expireInvites } from "./Invitations.ts"
import { choose, due, rulesFor } from "./Preferences.ts"
import { challenges, channels, deliveries, interactions, occurrences, receipts, telegramLinks } from "./Schema.ts"
import { interactionHash } from "./TelegramCommands.ts"
import { activeChannel } from "./TelegramLinks.ts"
import { deliver, type Result } from "./Transport.ts"

const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(destination))

// A re-registered channel gets a new target, so a send prepared for the old one must not reach the new one.
const sameTarget = (channel: typeof channels.$inferSelect) =>
  and(
    sql`${channels.credential} is not distinct from ${channel.credential}`,
    sql`${channels.link} is not distinct from ${channel.link}`
  )

const ready = (now: number) => and(eq(deliveries.state, "pending"), lte(deliveries.due, now))

const claim = Effect.fnUntraced(function*(id: string) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [channel] = yield* tx.select().from(channels).where(eq(channels.id, id)).for("update", { skipLocked: true })

    if (!channel) return

    const candidates = yield* tx.select({ delivery: deliveries, source: occurrences }).from(deliveries)
      .innerJoin(occurrences, eq(occurrences.id, deliveries.occurrence))
      .where(and(eq(deliveries.channel, id), ready(now)))
      .orderBy(deliveries.due, deliveries.id).limit(100).for("update", { of: deliveries, skipLocked: true })

    const rules = yield* rulesFor(tx, channel.owner)

    // Only the host can mark an alert as platform-issued. The app ID still selects owner preferences.
    const installationOf = ({ content }: typeof occurrences.$inferSelect) =>
      !content.platform && Schema.is(InstallationId)(content.app) ? content.app : undefined
    const installationIds = [...new Set(candidates.flatMap(({ source }) => installationOf(source) ?? []))]
    const rows = installationIds.length
      ? yield* tx.select().from(installations).where(inArray(installations.id, installationIds))
        .orderBy(installations.id).for("share")
      : []
    const apps = new Map(rows.map((row) => [row.id, row]))

    const selected: Array<string> = []
    const admitted = new Map<string, number>()
    let buttons: Array<{ label: string; token: string }> = []
    let answer: string | undefined

    for (const { delivery, source } of candidates) {
      const { content } = source
      const rule = choose(rules, content)
      const installation = installationOf(source)
      const installed = installation !== undefined
      const app = installed ? apps.get(installation) : undefined

      const denied = installed && (!app?.credential || app.status !== "active" || !app.healthy ||
        !app.grants.includes("notifications.send") || !app.release.manifest.notifications?.includes(content.category))
      const wrongLink = content.addressedLink !== undefined &&
        (channel.kind !== "telegram" || content.addressedLink !== channel.link ||
          !app?.grants.includes("telegram.commands"))
      const disabled = wrongLink || channel.verified === null || channel.disabled !== null ||
        source.owner !== channel.owner ||
        source.at < channel.created
      const when = denied || disabled ? null : due(rule, channel.kind, content.urgency, source.at, now)

      if (when === null || when > now) {
        yield* tx.update(deliveries).set({
          state: when === null ? "muted" : "pending",
          reason: denied ? "Application access revoked" : disabled ?
            "Channel unavailable" :
            when === null
            ? "Disabled by delivery rule"
            : rule.digest
            ? "Scheduled digest"
            : "Quiet hours",
          due: when ?? now,
          updated: now
        }).where(eq(deliveries.id, delivery.id))

        continue
      }

      const link = channel.kind === "telegram" ? channel.link : null
      const interactive = link !== null && content.interaction && app &&
        app.grants.includes("telegram.commands") && app.grants.includes("jobs.run") &&
        app.release.manifest.telegram?.some((item) => item.command === content.interaction?.command)

      if ((!rule.digest || interactive || content.addressedLink) && selected.length) continue

      // One channel lock serializes admission. Count distinct occurrences, including uncertain sends.
      if (rule.dailyLimit !== undefined && delivery.sentAt === null) {
        const scope = content.app + "/" + content.category
        let used = admitted.get(scope)

        if (used === undefined) {
          const [previous] = yield* tx.select({ total: count() }).from(deliveries)
            .innerJoin(occurrences, eq(occurrences.id, deliveries.occurrence))
            .where(and(
              eq(deliveries.channel, id),
              eq(occurrences.app, content.app),
              sql`${occurrences.content}->>'category' = ${content.category}`,
              gt(deliveries.sentAt, now - 86400000)
            ))

          used = previous.total
        }

        if (used >= rule.dailyLimit) {
          yield* tx.update(deliveries).set({ state: "muted", reason: "Daily limit reached", updated: now })
            .where(eq(deliveries.id, delivery.id))

          continue
        }

        admitted.set(scope, used + 1)
      }

      if (interactive && app && content.interaction) {
        const choices = content.addressedLink && content.interaction.choices
          ? content.interaction.choices
          : [{ label: "Respond to " + app.slug, key: content.dedupe }]
        const secret = opaqueToken()

        buttons = choices.map(({ label }, index) => ({
          label,
          token: choices.length === 1 ? secret : secret + "." + index
        }))

        yield* tx.insert(interactions).values(buttons.map(({ token }, index) => ({
          hash: interactionHash(token),
          link,
          app: app.id,
          revision: app.revision,
          command: content.interaction!.command,
          dedupe: choices[index].key,
          expires: now + 900000
        })))
      }

      if (content.addressedLink && app) answer = "From " + app.slug + "\n" + content.summary
      selected.push(delivery.id)

      if (!rule.digest || interactive || answer) break
    }

    if (!selected.length) return

    const batch = randomUUID()

    yield* tx.insert(receipts).values({ batch, channel: id, started: now, total: selected.length, outcome: "sending" })

    yield* tx.update(deliveries).set({
      state: "sending",
      reason: "Awaiting provider",
      sentAt: sql`coalesce(${deliveries.sentAt},${now})`,
      batch,
      updated: now,
      due: now + 30000,
      attempts: sql`${deliveries.attempts}+1`
    }).where(inArray(deliveries.id, selected))

    return { batch, channel, buttons, answer, total: selected.length }
  }))
})

const sendBatch = Effect.fn("Notifications.sendBatch")(function*(id: string) {
  const claimed = yield* claim(id)

  if (!claimed) return

  const db = yield* Database
  const credentials = yield* Credentials
  const { batch, channel, buttons, answer, total } = claimed

  const delivery = yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const [current] = yield* tx.select().from(channels).where(and(
      eq(channels.id, id),
      sameTarget(channel),
      isNull(channels.disabled)
    )).for("share")

    if (!current) return Effect.succeed({ outcome: "rejected", status: null } as const)

    const domain = yield* Config.String("OS_DOMAIN").pipe(Config.orElse(() => Config.String("DOMAIN"))).pipe(
      Config.withDefault("os.localhost")
    )
    const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))
    const host = "https://api." + domain + (port === 443 ? "" : ":" + port)
    const actor = { kind: "owner", id: current.owner, fresh: false } as const

    if (current.link) {
      const [link] = yield* tx.select({ chatId: telegramLinks.chatId }).from(telegramLinks).innerJoin(
        channels,
        yield* activeChannel
      ).where(
        and(eq(telegramLinks.id, current.link), eq(telegramLinks.owner, current.owner))
      )
      if (!link) return Effect.succeed({ outcome: "rejected", status: null } as const)
      return deliver(
        { kind: "telegram", chat: link.chatId.split("/")[0] },
        {
          buttons,
          text: answer ?? (total === 1
            ? "You have a new workspace notification."
            : "You have " + total + " new workspace notifications."),
          ...(!answer && { link: host.replace("https://api.", "https://console.") + "/inbox" })
        },
        batch
      )
    }
    if (!current.credential) return Effect.succeed({ outcome: "rejected", status: null } as const)

    return yield* credentials.use(
      { tx, actor, apps: [], now, traceId: batch, origin: host },
      current.credential,
      "notifications",
      "destination",
      Effect.fnUntraced(function*(value) {
        const target = yield* decode(Redacted.value(value))
        const text = total === 1
          ? "You have a new EnvoyOS notification."
          : "You have " + total + " new EnvoyOS notifications."

        return deliver(target, { text, link: host.replace("https://api.", "https://console.") + "/inbox" }, batch)
      })
    )
  })).pipe(
    Effect.catchTag(
      ["Unauthorized", "VaultError", "SchemaError"],
      () => Effect.succeed(Effect.succeed({ outcome: "failed", status: null } as const))
    )
  )

  // Provider calls run after the credential audit commits and database locks are released.
  const result: Result = yield* delivery
  const updated = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.update(deliveries).set({
      state: result.outcome === "pending"
        ? sql`case when ${deliveries.attempts} >= 3 then 'failed' else 'pending' end`
        : result.outcome,
      reason: result.outcome === "pending"
        ? sql`case when ${deliveries.attempts} >= 3 then 'Retry limit reached' else 'Rate limited' end`
        : {
          accepted: "Provider accepted",
          rejected: "Destination or provider rejected",
          unknown: "Verify provider outcome before resending",
          failed: "Check channel configuration"
        }[result.outcome],
      status: result.status,
      due: updated + 60000,
      updated
    }).where(and(eq(deliveries.batch, batch), eq(deliveries.state, "sending"))).returning({ id: deliveries.id })

    if (!rows.length) return

    if (buttons.length && result.outcome !== "accepted" && result.outcome !== "unknown") {
      yield* tx.delete(interactions).where(
        inArray(interactions.hash, buttons.map(({ token }) => interactionHash(token)))
      )
    }

    yield* tx.update(receipts).set({ finished: updated, outcome: result.outcome, status: result.status }).where(
      eq(receipts.batch, batch)
    )

    if (channel.kind === "push" && (result.status === 404 || result.status === 410)) {
      yield* tx.update(channels).set({ disabled: updated }).where(
        and(eq(channels.id, id), sameTarget(channel))
      )

      if (channel.credential) yield* tx.delete(vault).where(eq(vault.id, channel.credential))
    }
  }))
})

/**
 * Runs one bounded pass. A process lost after a send leaves an uncertain receipt for review.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fn("Notifications.tick")(function*(concurrency: number) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) => Effect.gen(function*() {
    yield* expireInvites(tx, now)

    const lost = yield* tx.update(deliveries).set({
      state: "unknown",
      reason: "Sender stopped before confirmation",
      updated: now
    })
      .where(and(eq(deliveries.state, "sending"), lte(deliveries.due, now))).returning({ batch: deliveries.batch })
    const batches = lost.flatMap((row) => row.batch ? [row.batch] : [])

    if (batches.length) {
      yield* tx.update(receipts).set({ outcome: "unknown", finished: now }).where(inArray(receipts.batch, batches))
    }
  }))

  const destinations = yield* db.selectDistinct({ id: deliveries.channel }).from(deliveries)
    .where(ready(now)).orderBy(deliveries.channel).limit(16)

  yield* Effect.forEach(destinations, ({ id }) =>
    sendBatch(id).pipe(
      Effect.catch((error) => Effect.logWarning("Notification channel unavailable", Cause.fail(error)))
    ), { concurrency, discard: true })

  if (destinations.length === 16) return Scheduler.Outcome.Worked()

  // Pending sends, lost senders and invitation links to scrub when their invitation expires.
  const [queued] = yield* db.select({ due: min(deliveries.due) }).from(deliveries)
    .where(sql`${deliveries.state} in ('pending', 'sending')`)
  const [links] = yield* db.select({
    expires: sql<number | null>`min(least(${invitations.redeemUntil}, ${invitations.expires}))`.mapWith(Number)
  }).from(challenges).innerJoin(invitations, eq(invitations.id, challenges.invitation))
    .where(isNotNull(challenges.link))

  return Scheduler.idleUntil(queued.due, links.expires)
})

/** @internal */
export const tick = dispatch(4)
