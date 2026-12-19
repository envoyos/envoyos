/**
 * Google Workspace and YouTube operation catalogue.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { identifier } from "../Contract.ts"
import { drive } from "./Drive.ts"
import { mail } from "./Mail.ts"
import { office } from "./Office.ts"
import { organizer } from "./Organizer.ts"
import { youtube } from "./YouTube.ts"

export { discover, identify, kinds, nextPage, origin } from "./Discovery.ts"

/**
 * A reconnect must return the same provider account.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const identity = "account"

/**
 * Operations available for explicit app grants.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations = [...organizer, ...mail, ...drive, ...office, ...youtube]

/**
 * Rejects malformed Google resource identifiers before request construction.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function validTarget(target: string, kind: string) {
  if (kind === "account") return target === "me"

  return Schema.is(identifier)(kind === "calendar" ? target.replaceAll("#", "_") : target)
}
