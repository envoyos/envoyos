/**
 * Connected accounts as the Console reads them.
 * @stability unstable
 * @since 0.0.1
 */
import { environment } from "@envoyos/protocol/Integrations"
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
  environment: Schema.optionalKey(environment)
})

/**
 * The decoded type of `Account`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Account = typeof Account.Type

/**
 * The health group an account belongs to in the accounts list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function accountHealth(account: Account): string {
  if (account.state === "disconnected") return "Disconnected"
  if (account.state === "reauthorize" || account.health === "consent") return "Needs reconnecting"
  if (account.health === "healthy") return "Healthy"
  if (account.health === "degraded") return "Degraded"

  return account.health || "Unknown"
}
