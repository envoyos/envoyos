/**
 * The issuer owns the recipient, application identity and allowed categories.
 * @stability unstable
 * @since 0.0.1
 */
import { Alert, ServiceError } from "@envoyos/api/Installed"
import type { Installation } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { send } from "@envoyos/notifications/Inbox"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

/**
 * Sends an installed app's alert to the owner's inbox in a category the app declared.
 * @internal
 */
export const notify = Effect.fn("Installed.notify")(function*(
  owner: OwnerId,
  client: Installation,
  category: string,
  payload: Schema.Json,
  transaction?: Transaction,
  addressedLink?: string
) {
  const alert = yield* Schema.decodeUnknownEffect(Alert, { onExcessProperty: "error" })(payload)
  const db = yield* Database

  const write = Effect.fnUntraced(function*(tx: Transaction) {
    const [app] = yield* tx.select().from(installations).where(eq(installations.id, client.id)).for("share")

    if (
      !app?.credential || app.revision !== client.revision || !app.healthy || app.status !== "active" ||
      !app.grants.includes("notifications.send") || category !== alert.category ||
      !app.release.manifest.notifications?.includes(category)
    ) return yield* new ServiceError({ reason: "Denied" })

    if (
      alert.interaction && (
        !app.grants.includes("telegram.commands") ||
        !app.release.manifest.telegram?.some((item) => item.command === alert.interaction?.command)
      )
    ) return yield* new ServiceError({ reason: "Denied" })

    if (alert.interaction?.choices && !addressedLink) return yield* new ServiceError({ reason: "Denied" })

    return yield* send(tx, owner, {
      ...alert,
      app: app.id,
      ...(addressedLink && { addressedLink })
    })
  })
  return yield* (transaction ? write(transaction) : db.transaction(write))
})
