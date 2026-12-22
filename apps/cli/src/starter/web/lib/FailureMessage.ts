/**
 * The generated `web/src/lib/failureMessage.ts`: one sentence for each failure the API declares.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `lib/failureMessage.ts`.
 * @internal
 */
export const failureMessage = `import { Cause, Option, Predicate } from "effect"

const messages: Record<string, string> = {
  Forbidden: "You don’t have access to this. Ask the owner to check your access.",
  Missing: "This note no longer exists. Go back to your notes.",
  Conflict: "This note changed. Reload it and try again.",
  Unavailable: "Notes is unavailable right now. Try again in a moment."
}

// A failure without a declared tag means the request never got an answer.
export function failureMessage(cause: Cause.Cause<unknown>, overrides: Record<string, string> = {}) {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause))
  const tag = Predicate.hasProperty(error, "_tag") && typeof error._tag === "string" ? error._tag : ""

  return overrides[tag] ?? messages[tag] ?? "Couldn’t reach Notes. Check your connection and try again."
}
`
