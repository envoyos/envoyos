/**
 * How a step sends its writes and repeats its reads.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { Cause, type Exit, Option, Predicate } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"
import { useEffect } from "react"

const copy: Readonly<Record<string, string>> = {
  FreshSignInRequired: "Nothing changed. Confirm it’s you to continue.",
  Unauthorized: "Your session ended. Sign in again to continue.",
  Forbidden: "Only the owner can change this.",
  Conflict: "Something else is being saved. Try again in a moment.",
  RateLimited: "Too many attempts. Wait a minute, then try again.",
  Budget: "A spending limit blocked this. Raise it in Console, then try again.",
  Unavailable: "The server is busy. Try again in a moment.",
  Invalid: "Check what you entered and try again."
}

/**
 * Why a write failed, in the server's words when it gave any. `field` names the value it refused.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Refusal {
  readonly text: string
  readonly field?: string
}

const refusalOf = (cause: Cause.Cause<unknown>): Refusal => {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause))
  const text = (name: string) =>
    Predicate.hasProperty(error, name) && typeof error[name] === "string" ? error[name] : undefined
  const field = text("field")

  return {
    text: text("detail") ?? copy[text("_tag") ?? ""] ?? "Couldn’t reach the server. Try again in a moment.",
    ...field !== undefined && { field }
  }
}

/**
 * Sends one write. `refusal` is set after a failure and cleared by the next attempt.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSetupWrite<I, A, E>(atom: Atom.AtomResultFn<I, A, E>) {
  const result = useAtomValue(atom)
  const submit = useAtomSet(atom, { mode: "promiseExit" }) as (input: I) => Promise<Exit.Exit<A, E>>
  const failed = AsyncResult.isFailure(result) && !result.waiting && !Cause.hasInterruptsOnly(result.cause)

  return { submit, pending: result.waiting, refusal: failed ? refusalOf(result.cause) : undefined }
}

const interval = 2000

/**
 * Reads `atom`, and reads it again every two seconds while `active` says so. A failed read counts as an answer, so
 * this keeps asking while the server restarts. It runs in a hidden tab too, because the owner may be in Telegram.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useRepeatedRead<A, E>(
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
  active: (value: A | undefined) => boolean
) {
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const value = Option.getOrUndefined(AsyncResult.value(result))
  const repeat = active(value)

  useEffect(() => {
    if (!repeat || result.waiting) return

    const timer = setTimeout(refresh, interval)

    return () => clearTimeout(timer)
  }, [refresh, repeat, result])

  return { value, refresh, failed: AsyncResult.isFailure(result) && !result.waiting }
}
