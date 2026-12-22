/**
 * The workspace has one owner. Aggregate only its current installation grants and ledger totals.
 * @stability unstable
 * @since 0.0.1
 */
import { limits, profiles, requests } from "@envoyos/ai/Schema"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { vault } from "@envoyos/identity/Schema"
import { deployment } from "@envoyos/integrations/Authority"
import { channels, deliveries, inbox, telegramLinks } from "@envoyos/notifications/Schema"
import { activeChannel } from "@envoyos/notifications/TelegramLinks"
import { providers } from "@envoyos/protocol/ai/Profiles"
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, sum } from "drizzle-orm"
import { Clock, Effect } from "effect"

const dependencies: Record<string, ReadonlyArray<string>> = {
  "Object storage": ["storage."],
  "Search": ["search."],
  "Models": ["intelligence."],
  "Inbox": ["notifications."],
  "Telegram": ["notifications.", "telegram."]
}

/**
 * Counts the active apps, unread inbox items, Telegram delivery state and vault keys for the owner's service view.
 * @internal
 */
export const serviceUsage = Effect.fnUntraced(function*(bot: boolean) {
  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis
  const apps = yield* db.select({ slug: installations.slug, grants: installations.grants })
    .from(installations).where(eq(installations.status, "active")).orderBy(installations.slug)
  const [unread] = yield* db.select({ total: count() }).from(inbox).where(isNull(inbox.read))
  const [chat] = bot ?
    yield* db.select({ id: channels.id }).from(channels)
      .innerJoin(telegramLinks, yield* activeChannel).limit(1) :
    []
  const [delivery] = chat ?
    yield* db.select({ state: deliveries.state }).from(deliveries)
      .where(
        and(eq(deliveries.channel, chat.id), inArray(deliveries.state, ["accepted", "failed", "rejected", "unknown"]))
      )
      .orderBy(desc(deliveries.updated)).limit(1) :
    []

  const keys = yield* db.select({ id: vault.id, purpose: vault.purpose }).from(vault).where(and(
    eq(vault.service, "ai"),
    eq(vault.suspended, false),
    inArray(vault.purpose, providers.literals.map((name) => environment + ":" + name))
  ))
  const models = yield* db.select({ config: profiles.config }).from(profiles)
    .where(and(eq(profiles.environment, environment), eq(profiles.current, true)))
  const active = models.filter(({ config }) => config.enabled)
  const policies = yield* db.select({ config: limits.config }).from(limits).where(eq(limits.environment, environment))
  const caps = policies.filter(({ config }) => !config.notifyOnly && !config.paused)
  const day = and(eq(requests.environment, environment), gte(requests.started, now - 86400000))
  const [usage] = yield* db.select({ attempts: count(), cost: sum(requests.cost) }).from(requests).where(day)
  const [last] = yield* db.select({ state: requests.state, reason: requests.reason }).from(requests)
    .where(and(day, isNotNull(requests.finished))).orderBy(desc(requests.started)).limit(1)
  const enabled = active.length || keys.length
  const paid = active.filter(({ config }) => config.provider !== "ollama")
  const missing = !active.length ?
    "Choose a model profile" :
    paid.some(({ config }) =>
        !config.integration &&
        !keys.some((key) =>
          key.purpose === environment + ":" + config.provider && (!config.connection || config.connection === key.id)
        )
      ) ?
    "Connect a model provider" :
    paid.length && !caps.length
    ? "Set a spending limit"
    : ""
  const rows = [
    { name: "Database", provider: "postgres", status: "Connected", detail: "Workspace readable" },
    { name: "Inbox", provider: "local", status: "Connected", detail: unread.total + " unread" },
    {
      name: "Telegram",
      provider: bot ? "bot" : "off",
      status: !bot
        ? "Off"
        : !chat
        ? "Incomplete"
        : delivery && delivery.state !== "accepted"
        ? "Unavailable"
        : "Configured",
      detail: !bot ? "Connect a bot to forward alerts" : !chat ?
        "Verify a private chat" :
        delivery
        ? "Last delivery " + delivery.state
        : "Chat linked. Send a test message in Notifications."
    },
    {
      name: "Models",
      provider: enabled ? "gateway" : "off",
      status: !enabled ? "Off" : missing ? "Incomplete" : last?.state === "failed" ? "Unavailable" : "Configured",
      detail: !enabled ?
        "Connect a provider or configure a local model" :
        [
          missing || active.length + " active profiles",
          usage.attempts + " attempts in 24h",
          "$" + (Number(usage.cost) / 1_000_000).toFixed(4) + " settled",
          last?.state === "failed" ? "Last attempt failed. " + (last.reason ?? "Check usage") : ""
        ].filter(Boolean).join(". ")
    }
  ]
  const dependents = (name: string) =>
    apps.filter(({ grants }) =>
      ["Database", "Backups", "Observability"].includes(name) ||
      dependencies[name]?.some((prefix) => grants.some((value) => value.startsWith(prefix)))
    ).map(({ slug }) => slug)
  return { rows, dependents }
})
