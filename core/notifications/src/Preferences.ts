/**
 * Choose routing overrides and calculate civil time delivery windows.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { type ChannelKind, type Notification, type Preference, Rule } from "@envoyos/protocol/Notifications"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { DateTime, Effect, Schema } from "effect"

import { preferences } from "./Schema.ts"

/**
 * Saves or clears a complete rule without changing other scopes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const save = Effect.fn("Notifications.savePreferences")(
  function*(tx: Transaction, owner: OwnerId, input: typeof Preference.Type) {
    const { app, category, rule } = input

    if (rule === null) {
      yield* tx.delete(preferences).where(
        and(eq(preferences.owner, owner), eq(preferences.app, app), eq(preferences.category, category))
      )
    } else {
      yield* tx.insert(preferences).values({ owner, app, category, rule }).onConflictDoUpdate({
        target: [preferences.owner, preferences.app, preferences.category],
        set: { rule }
      })
    }

    return { app, category, rule }
  }
)

const decodeRule = Schema.decodeUnknownEffect(Rule)

/**
 * Loads every rule the owner saved. One row per customized app and category, so the set stays small. Each rule is
 * decoded, so a field a later release adds gets its schema default, and a row that no longer decodes fails
 * `SchemaError` instead of routing on a partial rule.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const rulesFor = Effect.fnUntraced(function*(tx: Transaction, owner: OwnerId) {
  const rows = yield* tx.select().from(preferences).where(eq(preferences.owner, owner))

  return yield* Effect.forEach(rows, (row) => Effect.map(decodeRule(row.rule), (rule) => ({ ...row, rule })))
})

/**
 * Picks the most specific rule: app and category, then app, then category, then the owner default. Without
 * any match, every channel is off.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function choose(
  rows: ReadonlyArray<typeof preferences.$inferSelect>,
  { app, category }: Pick<Notification, "app" | "category">
): Rule {
  const find = (a: string, c: string) => rows.find((row) => row.app === a && row.category === c)?.rule

  return find(app, category) ?? find(app, "*") ?? find("*", category) ?? find("*", "*") ??
    { channels: [], timezone: "UTC", urgentBypass: false }
}

/**
 * Returns the next permitted instant, or null when the channel is muted. A late digest keeps its original day.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function due(rule: Rule, kind: ChannelKind, urgency: Notification["urgency"], created: number, now: number) {
  if (!rule.channels.includes(kind)) return null
  if (rule.urgentBypass && urgency === "urgent") return now

  const timeZone = DateTime.zoneMakeNamedUnsafe(rule.timezone)
  const wall = (instant: number) => DateTime.toDate(DateTime.makeZonedUnsafe(instant, { timeZone }))
  const timestamp = (date: Date, disambiguation: "compatible" | "later" = "compatible") =>
    DateTime.toEpochMillis(
      DateTime.makeZonedUnsafe(date, { timeZone, adjustForTimeZone: true, disambiguation })
    )

  let when = now

  if (rule.digest) {
    const { weekday, minute } = rule.digest
    const next = wall(created)

    if (weekday !== undefined) next.setUTCDate(next.getUTCDate() + (weekday - next.getUTCDay() + 7) % 7)

    next.setUTCHours(0, minute, 0, 0)

    if (timestamp(next) < created) next.setUTCDate(next.getUTCDate() + (weekday === undefined ? 1 : 7))

    when = Math.max(now, timestamp(next))
  }

  if (rule.quiet) {
    const { start, end } = rule.quiet
    const next = wall(when)
    const minute = next.getUTCHours() * 60 + next.getUTCMinutes()

    const quiet = start < end ? minute >= start && minute < end : minute >= start || minute < end

    if (quiet) {
      if (minute >= end) next.setUTCDate(next.getUTCDate() + 1)

      next.setUTCHours(0, end, 0, 0)

      // During a repeated hour, the first occurrence of the quiet end may have passed.
      const first = timestamp(next)

      when = first < when ? timestamp(next, "later") : first
    }
  }

  return when
}
