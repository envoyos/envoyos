/**
 * The time zones Console offers and accepts.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Every IANA time zone this browser knows, with UTC first. Built once, because the list has about 400 entries.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const timeZones: ReadonlyArray<string> = Array.from(new Set(["UTC", ...Intl.supportedValuesOf("timeZone")]))

/**
 * Whether `zone` names a time zone this browser can format in, such as `Asia/Kolkata`. Rejects typos such as
 * `Asia/Kolkatta` and offsets such as `UTC+5`, which a maintenance window cannot be computed in.
 *
 * ```ts
 * import { isTimeZone } from "./lib/timeZones.ts"
 *
 * isTimeZone("Asia/Kolkata") // true
 * isTimeZone("UTC+5") // false
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function isTimeZone(zone: string) {
  if (!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/.test(zone)) return false

  // The constructor throws a RangeError for a zone the browser does not know.
  try {
    return Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone !== ""
  } catch {
    return false
  }
}

/**
 * This browser's own name for `zone`, or for the zone of the device without one. One zone can have two names, such as
 * `Asia/Calcutta` and `Asia/Kolkata`, so compare two zones by this name.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function canonicalZone(zone: string | undefined) {
  const known = zone && isTimeZone(zone) ? zone : undefined

  return Intl.DateTimeFormat("en", { timeZone: known }).resolvedOptions().timeZone
}
