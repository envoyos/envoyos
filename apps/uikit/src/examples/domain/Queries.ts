/**
 * Query parameters the read endpoints share: which account, from when, over how many days.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { AccountId } from "./Ids.ts"

/**
 * The account a read is about.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountQuery = { account: AccountId }

/**
 * Only what happened from `since` (an ISO date-time) on; everything when left out.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SinceQuery = { since: Schema.optionalKey(Schema.DateTimeUtcFromString) }

/**
 * A window of `days` days back from now, 1 to 3650 (ten years: all of it); each endpoint says its default.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WindowQuery = {
  days: Schema.optionalKey(
    Schema.NumberFromString.check(Schema.isInt(), Schema.isBetween({ minimum: 1, maximum: 3650 }))
  )
}
