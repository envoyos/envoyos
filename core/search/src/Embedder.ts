/**
 * The embedding call search depends on. Core AI depends on this package, so search cannot import the AI gateway.
 * The server provides this service through the gateway's `system/search-embedding` role.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { embeddingDimension, privacy } from "@envoyos/protocol/ai/Profiles"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Context, type Effect, Schema } from "effect"

/**
 * An embedding call that returned no vectors. `Budget`, `Limited` and `Unavailable` are transient: the caller retries
 * later without counting an attempt. `Malformed` and `Invalid` count an attempt.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class EmbeddingError extends Schema.TaggedError<EmbeddingError>()("EmbeddingError", {
  reason: Schema.Literals(["Budget", "Limited", "Unavailable", "Malformed", "Invalid"])
}) {}

/**
 * One batch to embed. `key` makes the call idempotent. `inputs` holds 1 to 128 texts. The call is charged to the
 * installation owner, whoever owns the documents.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface EmbeddingRequest {
  readonly privacy: typeof privacy.Type
  readonly inputs: ReadonlyArray<string>
  readonly key: string
  readonly trace: string
}

/**
 * Vectors in input order, with the model that produced them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Embedding {
  readonly vectors: ReadonlyArray<ReadonlyArray<number>>
  readonly dimension: typeof embeddingDimension.Type
  readonly profile: string
  readonly provider: string
  readonly model: string
}

/**
 * Embeds text for search. Every call runs outside a database transaction.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Embedder extends Context.Service<Embedder, {
  readonly embed: (request: EmbeddingRequest) => Effect.Effect<Embedding, EmbeddingError | EffectDrizzleQueryError>
}>()("@envoyos/search/Embedder") {}
