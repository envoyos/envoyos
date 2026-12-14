/**
 * Authorize each SDK attempt against the role and revision selected for this turn.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Principal } from "@envoyos/integrations/Authority"
import { Effect, Predicate } from "effect"
import { AiError } from "effect/ai"

import { finish, reserve } from "../budgets/Ledger.ts"
import type { Counts } from "../budgets/Price.ts"
import { AIError, reject } from "../Errors.ts"
import { access, type Profile, resolve } from "../Models.ts"

/**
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
    key: crypto.randomUUID(),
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
  const row = yield* reserve(principal, app, input, profile, 0, {})

  // Stream finalizers run after dispatch. Bind them to this reservation and its original profile.
  const settle = (usage: Counts | undefined, missing: "Unknown" | "Interrupted" = "Unknown") =>
    finish(row.id, profile, null, usage, usage ? undefined : missing).pipe(
      Effect.provideService(Database, db),
      Effect.mapError(unavailable)
    )

  return { apiKey, settle }
}, Effect.mapError(unavailable))
