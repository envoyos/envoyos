/**
 * Messages for API refusals that keep the owner signed in.
 * @stability unstable
 * @since 0.0.1
 */
import { Cause, Option, Predicate } from "effect"
import type { AsyncResult } from "effect/reactivity"

const messages: Record<string, string> = {
  FreshSignInRequired: "Sign in again, then reopen this run and check its current state.",
  Forbidden: "Access is turned off for this action. Check the app’s grants and kill switches.",
  Reauthorize: "This account needs to be reconnected. Reconnect it from Connected accounts, then try again."
}

/**
 * Return the tag of the first typed failure in a result, such as `Conflict` or `Forbidden`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function failureTag(result: AsyncResult.AsyncResult<unknown, unknown>) {
  if (result._tag !== "Failure") return undefined

  const error = Option.getOrUndefined(Cause.findErrorOption(result.cause))

  return Predicate.isObject(error) && typeof error._tag === "string" ? error._tag : undefined
}

/**
 * Explain a policy refusal or a stale account. Other failures return `undefined` so callers keep their own text.
 * A 401 signs the owner out at the API transport (`apiConnectionAtom`) and never reaches this message.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function accessFailure(result: AsyncResult.AsyncResult<unknown, unknown>) {
  const tag = failureTag(result)

  return tag ? messages[tag] : undefined
}
