/**
 * Record lookups the domain actions share: find a record by id or fail `Missing`, and replace it in its list.
 * @stability unstable
 * @since 0.0.1
 */
import { Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

/**
 * The record of `list` that `match` picks, or `Missing`.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const find = <A>(list: ReadonlyArray<A>, match: (record: A) => boolean): Result.Result<A, Missing> => {
  const found = list.find(match)

  return found === undefined ? Result.fail(new Missing({})) : Result.succeed(found)
}

/**
 * `list` with every record `match` picks replaced by `change(record)`.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const replace = <A>(
  list: ReadonlyArray<A>,
  match: (record: A) => boolean,
  change: (record: A) => A
): ReadonlyArray<A> => list.map((record) => match(record) ? change(record) : record)
