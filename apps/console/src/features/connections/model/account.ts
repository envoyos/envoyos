/**
 * Connected accounts as the Console reads them.
 * @stability unstable
 * @since 0.0.1
 */
import { Environment } from "@envoyos/protocol/Integrations"
import { Schema } from "effect"

/**
 * A connected provider account. Health and state stay open strings because providers report their own values.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Account = Schema.Struct({
  id: Schema.String,
  provider: Schema.String,
  label: Schema.String,
  state: Schema.String,
  health: Schema.String,
  oauth: Schema.optionalKey(Schema.Boolean),
  origin: Schema.optionalKey(Schema.String),
  subject: Schema.optionalKey(Schema.String),
  description: Schema.optionalKey(Schema.String),
  scopes: Schema.optionalKey(Schema.Array(Schema.String)),
  createdAt: Schema.optionalKey(Schema.NullOr(Schema.Number)),
  lastUsed: Schema.optionalKey(Schema.NullOr(Schema.Number)),
  checked: Schema.optionalKey(Schema.NullOr(Schema.Number)),
  environment: Schema.optionalKey(Environment)
})

/**
 * The decoded type of `Account`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Account = typeof Account.Type

/**
 * Whether an account works, in the words every list and page uses.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function accountHealth(account: Account): string {
  if (account.state === "disconnected") return "Disconnected"
  if (account.state === "reauthorize" || account.health === "consent") return "Needs reconnecting"
  if (account.health === "healthy") return "Working"
  if (account.health === "degraded") return "Having trouble"

  return account.health || "Unknown"
}

/**
 * One account with the columns its list shows. `apps` are the apps that may use it now.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function accountRow(account: Account, apps: ReadonlyArray<{ readonly id: string; readonly name: string }>) {
  return {
    ...account,
    status: accountHealth(account),
    lastUse: account.lastUsed ?? undefined,
    apps: apps.map((app) => app.id),
    usedBy: apps.map((app) => app.name).join(", ")
  }
}
