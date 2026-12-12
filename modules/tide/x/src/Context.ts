/**
 * What X shows around the feed: trends, people it recommends, "About this account", and lists of people from X's
 * REST API (who follows whom).
 *
 * @since 0.0.1
 */
import type { XUserId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { RawUser } from "./Raw.ts"
import { type ParsedUser, parseUser } from "./Users.ts"

/**
 * A trend as X listed it: its name, its line of context, whether it was paid for, and its place.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface XTrend {
  readonly name: string
  readonly context: string | null
  readonly promoted: boolean
  readonly position: number
}

/**
 * What "About this account" says: where the account is based, where it signed up, how often its handle changed and
 * when last, and since when it's verified.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface XAbout {
  readonly userId: XUserId
  readonly basedIn: string | null
  readonly source: string | null
  readonly handleChanges: number | null
  readonly lastHandleChange: DateTime.Utc | null
  readonly verifiedSince: DateTime.Utc | null
}

const at = (value: unknown, ...path: ReadonlyArray<string>): unknown => {
  let current = value
  for (const key of path) current = Predicate.hasProperty(current, key) ? current[key] : undefined
  return current
}

const text = (value: unknown) => Predicate.isString(value) && value !== "" ? value : null

const millis = (value: unknown): DateTime.Utc | null => {
  const input = Predicate.isString(value) && /^\d+$/.test(value) ? Number(value) : value
  if (!Predicate.isNumber(input)) return null
  return Option.getOrNull(DateTime.make(input).pipe(Option.map(DateTime.toUtc)))
}

/**
 * The trends in an `ExploreSidebar` or `ExplorePage` response, in the order X listed them.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const trendsOf = (body: unknown): ReadonlyArray<XTrend> => {
  const trends: Array<XTrend> = []
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!Predicate.isObject(value)) return
    if (at(value, "__typename") === "TimelineTrend" && Predicate.isString(at(value, "name"))) {
      trends.push({
        name: at(value, "name") as string,
        context: text(at(value, "trend_metadata", "meta_description")) ?? text(at(value, "description")),
        promoted: at(value, "promoted_metadata") !== undefined,
        position: trends.length + 1
      })
      return
    }
    for (const child of Object.values(value)) walk(child)
  }
  walk(body)
  return trends
}

/**
 * "About this account" in an `AboutAccountQuery` response, or `undefined` when it holds none.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const aboutOf = (body: unknown): XAbout | undefined => {
  const result = at(body, "data", "user_result_by_screen_name", "result")
  const userId = at(result, "rest_id")
  const about = at(result, "about_profile")
  if (!Predicate.isString(userId) || about === undefined) return undefined
  const changes = at(about, "username_changes", "count")
  return {
    userId: userId as XUserId,
    basedIn: text(at(about, "account_based_in")),
    source: text(at(about, "source")),
    handleChanges: Predicate.isString(changes) || Predicate.isNumber(changes) ? Number(changes) : null,
    lastHandleChange: millis(at(about, "username_changes", "last_changed_at_msec")),
    verifiedSince: millis(at(result, "verification_info", "reason", "verified_since_msec"))
  }
}

const decodeUser = Schema.decodeUnknownResult(RawUser)

/**
 * The people in a response of X's REST API: a list (`{ users: [...] }`, as `friends/following/list`) or
 * recommendations (`[{ user }]`). Each is a v1 user, flat, read as X's `legacy` shape, with how they stand towards the
 * account signed in.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const restUsersOf = (body: unknown): ReadonlyArray<ParsedUser> => {
  const listed = at(body, "users")
  const entries = Array.isArray(listed)
    ? listed
    : Array.isArray(body)
    ? body.map((entry) => at(entry, "user"))
    : []
  return entries.flatMap((entry) => {
    const id = at(entry, "id_str")
    if (!Predicate.isString(id)) return []
    const parsed = Result.flatMap(
      Result.mapError(decodeUser({ rest_id: id, legacy: entry }), (issue) => issue.message),
      parseUser
    )
    return Result.isSuccess(parsed) && parsed.success !== undefined ? [parsed.success] : []
  })
}
