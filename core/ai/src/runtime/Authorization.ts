/**
 * Authorize each SDK attempt against the role and revision selected for this turn.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import type { Principal } from "@envoyos/integrations/Authority"
import { Cause, Effect, Option, Predicate } from "effect"
import { AiError } from "effect/ai"
import { randomUUID } from "node:crypto"

import { finish, reserve } from "../budgets/Ledger.ts"
import type { Counts } from "../budgets/Price.ts"
import { AIError, reject } from "../Errors.ts"
import { access, type Profile, resolve } from "../Models.ts"

/**
 * The caller, application, role and model profile a turn was approved for. Every attempt must still match it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Binding {
  readonly principal: Principal
  readonly app: string
  readonly role: string
  readonly selected: Profile
}

/**
 * Maps any authorization or ledger failure to an SDK `AiError`. The method says whether a budget or the dispatch
 * refused the attempt; the description never names the profile or the cause.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const unavailable = (error: unknown) => AiError.make({
  module: "Intelligence",
  method: error instanceof AIError && error.reason === "Budget" ? "budget" : "dispatch",
  reason: new AiError.InvalidRequestError({ description: "The model profile or budget is unavailable." })
})

/**
 * Classifies a failed or interrupted attempt for the ledger. Rate limits and authentication failures settle at zero
 * usage; everything else keeps the usage the provider reported.
 *
 * @internal
 */
export function failure(cause: Cause.Cause<AiError.AiError>) {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause))
  if (!error) return Cause.hasInterrupts(cause) ? "Interrupted" : "Unknown"

  switch (error.reason._tag) {
    case "RateLimitError":
    case "QuotaExhaustedError":
      return "Limited"
    case "AuthenticationError":
      return "Denied"
    default:
      return "Unknown"
  }
}

/**
 * Checks one SDK attempt against its turn's binding, reserves its full context in the budget ledger and returns the
 * provider key with a `settle` function that records the attempt's final usage. Fails with `unavailable` when the
 * request is malformed, the profile changed since the turn began, a required mode or tool is missing, the key is
 * gone or the budget refuses the reservation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authorize = Effect.fnUntraced(function*(
  { principal, app, role, selected }: Binding,
  streaming: boolean,
  request: {
    provider: Profile["provider"]
    model: string | null | undefined
    messages: unknown
    maxTokens: number | null | undefined
    tools: boolean
    structured: boolean
  }
) {
  // The SDK adapters call the provider as soon as this returns.
  yield* outside("ai.model")(Effect.void)

  // The ledger reserves the entire context. Encoded image bytes are not text tokens.
  let vision = false
  const prompt = JSON.stringify(request.messages, (_, value: unknown) => {
    if (
      Predicate.isObject(value) && "type" in value &&
      (value.type === "image" || value.type === "input_image" || value.type === "image_url")
    ) {
      vision = true
      return undefined
    }

    return value
  })

  if (!request.maxTokens || !Number.isSafeInteger(request.maxTokens) || request.maxTokens < 1 || !prompt) {
    return yield* reject("Denied")
  }

  const input = {
    profile: role,
    revision: selected.revision,
    key: randomUUID(),
    prompt,
    maxTokens: request.maxTokens
  }
  const [profile] = yield* resolve(principal, app, input, streaming)

  if (
    profile.name !== selected.name || profile.revision !== selected.revision ||
    profile.provider !== request.provider || profile.provider !== selected.provider ||
    profile.model !== request.model || (request.tools && !profile.tools) ||
    (vision && !profile.modes.includes("vision")) ||
    (request.structured && !profile.modes.includes("structured"))
  ) return yield* reject("Denied")

  const apiKey = yield* access(principal, profile)

  if (!apiKey) return yield* reject("Denied")

  const db = yield* Database
  const row = yield* reserve(principal, app, input, profile, 0, {}, streaming, { ...request, vision })

  // Stream finalizers run after dispatch. Bind them to this reservation and its original profile. A failed or
  // interrupted attempt records its reason and still settles at the usage the provider reported.
  const settle = (usage: Counts | undefined, reason?: ReturnType<typeof failure>) =>
    finish(
      row.id,
      profile,
      null,
      reason === "Limited" || reason === "Denied"
        ? { input: 0, output: 0, cached: 0, reasoning: 0, tools: 0 }
        : usage,
      reason ?? (usage ? undefined : "Unknown")
    ).pipe(
      Effect.provideService(Database, db),
      Effect.mapError(unavailable)
    )

  return { apiKey, settle }
}, Effect.mapError(unavailable))
