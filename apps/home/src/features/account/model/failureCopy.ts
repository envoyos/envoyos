/**
 * The status line for a failed account action, by error tag.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Cause, Option, Predicate } from "effect"

// Tags whose remedy is the same whatever the person submitted. Every other failure takes the action's own copy.
const messages: Readonly<Record<string, string>> = {
  RateLimited: "Too many attempts. Wait a minute, then try again.",
  Unavailable: "The workspace is busy right now. Try again in a moment.",
  CeremonyCancelled: "Passkey verification was cancelled. Try again when you’re ready.",
  PasskeyRequired: "Passkey verification didn’t finish. If no prompt appeared, open this page in Chrome or Safari.",
  WrongCode: "That code doesn’t match. Check the latest email and try again.",
  FreshSignInRequired: "Verify it’s you again, then try once more."
}

/**
 * The fallback for a refused verification, when nothing more specific applies.
 *
 * @stability unstable
 * @category copy
 * @since 0.0.1
 */
export const verificationFailed = "Couldn’t verify your identity. Check your sign-in details and try again."

/**
 * The fallback for a refused username and password.
 *
 * @stability unstable
 * @category copy
 * @since 0.0.1
 */
export const passwordRefused = "Check your username and password and try again."

/**
 * The copy for a failed action. A rate limit, a busy server, a cancelled or missing passkey, a wrong invitation code
 * and a stale verification each have their own message. Refusals, lost connections and defects show `fallback`,
 * which names what to check for that action.
 *
 * ```ts
 * import { Cause } from "effect"
 * import { CeremonyCancelled } from "./features/account/model/accountErrors.ts"
 * import { failureCopy } from "./features/account/model/failureCopy.ts"
 *
 * failureCopy(Cause.fail(new CeremonyCancelled()), "Check your passkey.")
 * // "Passkey verification was cancelled. Try again when you’re ready."
 * ```
 *
 * @stability unstable
 * @category copy
 * @since 0.0.1
 */
export function failureCopy(cause: Cause.Cause<unknown>, fallback: string) {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause))
  const tag = Predicate.hasProperty(error, "_tag") && typeof error._tag === "string" ? error._tag : undefined

  return tag !== undefined && Object.hasOwn(messages, tag) ? messages[tag]! : fallback
}

const verificationRefusals: ReadonlyArray<string> = ["FreshSignInRequired", "Unauthorized", "Forbidden"]

/**
 * Whether the server refused an owner action because it wants to see who is asking: no session, a guest's session, or
 * a sign-in that is too old.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const needsVerification = (cause: Cause.Cause<unknown>) =>
  Cause.findErrorOption(cause).pipe(
    Option.exists((error) => verificationRefusals.some((tag) => Predicate.isTagged(error, tag)))
  )
