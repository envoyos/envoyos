/**
 * One message for each typed API failure.
 * @stability unstable
 * @since 0.0.1
 */
import type {
  Budget,
  Conflict,
  Forbidden,
  FreshSignInRequired,
  Invalid,
  Malformed,
  Missing,
  PayloadTooLarge,
  QuotaExceeded,
  RateLimited,
  Reauthorize,
  StaleRelease,
  Unauthorized,
  Unavailable,
  UploadRejected
} from "@envoyos/sdk/Errors"
import { Cause, Option, Predicate } from "effect"
import type { AsyncResult } from "effect/reactivity"

/**
 * The tag of every failure `@envoyos/sdk/Errors` declares.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FailureTag = (
  | Invalid
  | Unauthorized
  | Forbidden
  | FreshSignInRequired
  | Reauthorize
  | Missing
  | Conflict
  | UploadRejected
  | StaleRelease
  | PayloadTooLarge
  | QuotaExceeded
  | Budget
  | RateLimited
  | Malformed
  | Unavailable
)["_tag"]

/**
 * The text for each failure tag. A new tag in `@envoyos/sdk/Errors` is a type error until it has a message here.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const failureMessages = {
  Invalid: "Some values aren’t valid. Check the highlighted fields and try again.",
  Unauthorized: "Your session ended. Sign in again to continue.",
  Forbidden: "Access is turned off for this action. Check the app’s grants and kill switches.",
  FreshSignInRequired: "Nothing changed. This needs you to confirm it’s you. Try again when you’re ready.",
  Reauthorize: "This account needs to be reconnected. Reconnect it from Connected accounts, then try again.",
  Missing: "This item no longer exists, or you can’t see it. Go back to the list and reload it.",
  Conflict: "This changed since you opened it. Reload to see the latest version, then try again.",
  UploadRejected: "The upload didn’t complete. Check the file and upload it again.",
  StaleRelease: "A newer Console is available. Reload the page to continue.",
  PayloadTooLarge: "This is larger than the limit. Choose a smaller file or less content.",
  QuotaExceeded: "The storage quota is full. Free some space or raise the quota, then try again.",
  Budget: "An AI budget blocked this request. Review the budget, then try again.",
  RateLimited: "Too many requests. Wait a moment, then try again.",
  Malformed: "A connected service sent a response EnvoyOS can’t use. Try again later.",
  Unavailable: "The service is temporarily unavailable. Try again in a moment."
} satisfies Record<FailureTag, string>

const isFailureTag = (tag: string): tag is FailureTag => Object.hasOwn(failureMessages, tag)

/**
 * The tag of the first typed failure in a result, such as `Conflict` or `FreshSignInRequired`. Defects and
 * interruptions have no tag.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function failureTag(result: AsyncResult.AsyncResult<unknown, unknown>): FailureTag | undefined {
  if (result._tag !== "Failure") return undefined

  const error = Option.getOrUndefined(Cause.findErrorOption(result.cause))
  if (!Predicate.isObject(error) || typeof error._tag !== "string") return undefined

  return isFailureTag(error._tag) ? error._tag : undefined
}

/**
 * The message for a typed failure, or `undefined` for anything else, such as a lost connection, so the caller can
 * show its own text. A 401 also signs the owner out at the API transport (`apiConnectionAtom`).
 *
 * ```tsx
 * import { failureMessage } from "./lib/failureMessage.ts"
 *
 * const message = failureMessage(result) ?? "Couldn’t save the budget. Check your connection and try again."
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function failureMessage(result: AsyncResult.AsyncResult<unknown, unknown>): string | undefined {
  const tag = failureTag(result)

  return tag && failureMessages[tag]
}

/**
 * The sentence for a write that failed without a typed error, such as a lost connection or a response Console could
 * not read.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const connectionFailure = "Couldn’t reach the server. Check your connection and try again."

/**
 * Copy that replaces the generic sentence for some failure tags, and `fallback` for a failure with no typed error.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FailureCopy = Partial<Record<FailureTag, string>> & { readonly fallback?: string }

/**
 * The message a write shows after it settles as a failure, or `undefined` while it runs, after an interruption and
 * on success. A typed failure reads the caller's copy for its tag, then the generic sentence. Every other failure,
 * such as a dropped connection or a response that fails to decode, reads `fallback`, then `connectionFailure`, so
 * the owner always learns that the write did not land.
 *
 * ```ts
 * import { writeFailure } from "./lib/failureMessage.ts"
 *
 * const message = writeFailure(result, { Conflict: "A connection with this name already exists." })
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function writeFailure(
  result: AsyncResult.AsyncResult<unknown, unknown>,
  copy: FailureCopy = {}
): string | undefined {
  if (result._tag !== "Failure" || result.waiting || Cause.hasInterruptsOnly(result.cause)) return undefined

  const tag = failureTag(result)
  if (tag === undefined) return copy.fallback ?? connectionFailure

  return copy[tag] ?? failureMessages[tag]
}

/**
 * The provider's own explanation carried by a typed failure, such as an unknown model ID. The server removes
 * credentials and request content before it sends one, so it can be shown as is.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function failureDetail(result: AsyncResult.AsyncResult<unknown, unknown>): string | undefined {
  if (result._tag !== "Failure") return undefined

  const error = Option.getOrUndefined(Cause.findErrorOption(result.cause))

  return Predicate.hasProperty(error, "detail") && Predicate.isString(error.detail) ? error.detail : undefined
}
