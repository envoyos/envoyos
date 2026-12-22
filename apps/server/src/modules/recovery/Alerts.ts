/**
 * Persist one alert per transition even across scheduler restarts.
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { send } from "@envoyos/notifications/Inbox"
import { inbox } from "@envoyos/notifications/Schema"
import { externalReports } from "@envoyos/recovery/External"
import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

/**
 * Sends the owner one inbox alert when the recovery checks change between failing and passing.
 * @internal
 */
export const recordRecovery = Effect.fnUntraced(function*(values: Record<string, number>) {
  const reports = Object.entries(values).filter(([key]) => key.endsWith("_status"))
  if (!reports.length) return

  const failed = reports.some(([, status]) => status !== 1)
  const db = yield* Database
  yield* db.transaction((tx) => Effect.gen(function*() {
    const [account] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
    if (!account) return

    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('recovery-alert', 0))`)
    const [last] = yield* tx.select({ content: inbox.content }).from(inbox).where(and(
      eq(inbox.owner, account.id),
      eq(inbox.app, "system"),
      eq(inbox.category, "recovery")
    )).orderBy(desc(inbox.updated)).limit(1)
    if ((last?.content.urgency === "high") === failed) return

    yield* send(tx, account.id, {
      app: "system",
      platform: true,
      category: "recovery",
      dedupe: "recovery:" + randomUUID(),
      urgency: failed ? "high" : "normal",
      title: failed ? "Recovery needs attention" : "Recovery checks passed again",
      summary: failed
        ? "Open Backups to check the snapshot, kit, object coverage and restore drill."
        : "The scheduled backup and restore checks are current. Keep the matching kit off the host."
    })
  }))
})

/**
 * Reads the external recovery reports and records their alert.
 * @internal
 */
export const alertRecovery = externalReports.pipe(Effect.flatMap(recordRecovery))
