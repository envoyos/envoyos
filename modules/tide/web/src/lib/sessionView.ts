// What the signed-in frame shows, from the answer to "who is signed in".
import type { SignedIn } from "@envoyos/tide-domain/api/AuthApi"
import * as Cause from "effect/Cause"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

/**
 * `loading` before the first answer; `signedIn` with the user (kept while a later read fails for another reason);
 * `signIn` for a visitor never signed in here; `signedOut` when a session shown on this page ended (expired, or
 * signed out elsewhere); `outdated` when this build is older than the server's contract; `unreachable` otherwise.
 */
export type SessionView =
  | { readonly _tag: "loading" }
  | { readonly _tag: "signedIn"; readonly signedIn: SignedIn }
  | { readonly _tag: "signIn" }
  | { readonly _tag: "signedOut" }
  | { readonly _tag: "outdated" }
  | { readonly _tag: "unreachable" }

/** The frame's view of `result`, the session query's latest answer. */
export const sessionView = (result: AsyncResult.AsyncResult<SignedIn, { readonly _tag: string }>): SessionView => {
  if (AsyncResult.isInitial(result)) return { _tag: "loading" }
  if (AsyncResult.isSuccess(result)) return { _tag: "signedIn", signedIn: result.value }

  const error = Option.getOrUndefined(Cause.findErrorOption(result.cause))
  const shown = Option.isSome(result.previousSuccess)
  if (error?._tag === "Unauthenticated") return shown ? { _tag: "signedOut" } : { _tag: "signIn" }
  if (error?._tag === "ClientOutdated") return { _tag: "outdated" }
  if (shown) return { _tag: "signedIn", signedIn: result.previousSuccess.value.value }
  return { _tag: "unreachable" }
}
