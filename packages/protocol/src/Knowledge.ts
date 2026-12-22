/**
 * Retrieval limits, model-index changes and repeatable model comparisons.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { Generation, GenerationRequest } from "./ai/Generation.ts"
import { EmbeddingDimension, Privacy } from "./ai/Profiles.ts"

const name = Schema.NonEmptyString.check(Schema.isMaxLength(128))

/**
 * A bounded query with optional semantic retrieval.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Query = Schema.Struct({
  query: Schema.NonEmptyString.check(Schema.isMaxLength(200)),
  strategy: Schema.Literals(["lexical", "semantic", "hybrid"]),
  limit: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 20 })),
  bytes: Schema.Int.check(Schema.isBetween({ minimum: 64, maximum: 65536 })),
  tokens: Schema.Int.check(Schema.isBetween({ minimum: 32, maximum: 32768 }))
})

/**
 * A replacement index pins a model revision and an explicit data policy.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Index = Schema.Struct({
  profile: name,
  revision: Schema.Int.check(Schema.isGreaterThan(0)),
  privacy: Privacy,
  dimension: EmbeddingDimension,
  batch: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 }))
})

/**
 * Evaluations are owner-initiated and require a per-call ceiling.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EvaluationRequest = Schema.Struct({
  consent: Schema.Literal(true),
  pinnedProfile: Schema.optionalKey(name),
  app: name,
  profiles: Schema.Array(name).check(Schema.isBetweenLength(1, 5)),
  maxCost: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000000000 })),
  cases: Schema.Array(Schema.Struct({
    name,
    input: GenerationRequest,
    expected: Schema.Array(name),
    citations: Schema.Array(name)
  })).check(Schema.isBetweenLength(1, 20))
})

/**
 * A grounded request can ask for context only from its authenticated application.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const GroundedRequest = Schema.Struct({ input: GenerationRequest, retrieve: Query })

/**
 * The result of one evaluation case on one profile. A failed case keeps only the failure reason and the provider's
 * sanitized `detail`, when it gave one. `accuracy` and
 * `citations` are the share of expected markers found, or null when the case expected none. `cost` is microdollars
 * and `duration` milliseconds. An embedding case reports the vector size the model returned as `dimension`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EvaluationEntry = Schema.Union([
  Schema.Struct({
    profile: name,
    name,
    duration: Schema.Number,
    success: Schema.Literal(false),
    reason: Schema.String,
    detail: Schema.optionalKey(Schema.String)
  }),
  Schema.Struct({
    profile: name,
    name,
    duration: Schema.Number,
    success: Schema.Literal(true),
    request: Uuid,
    model: Schema.String,
    revision: Schema.Int,
    schemaValid: Schema.NullOr(Schema.Boolean),
    accuracy: Schema.NullOr(Schema.Number),
    citations: Schema.NullOr(Schema.Number),
    cost: Schema.NullOr(Schema.Number),
    tools: Schema.Array(Schema.String),
    dimension: Schema.optionalKey(EmbeddingDimension)
  })
])

/**
 * A saved comparison. It keeps measurements only, never the test prompts or the model output.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Evaluation = Schema.Struct({
  id: Uuid,
  created: Schema.Number,
  app: Schema.String,
  report: Schema.Array(EvaluationEntry)
})

/**
 * One pass of an index build. `complete` is true once every current document has a vector and the index is active.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const IndexResult = Schema.Struct({ model: Schema.String, indexed: Schema.Int, complete: Schema.Boolean })

/**
 * A live source that a retrieval quoted, identified by its kind, ID and revision.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Source = Schema.Struct({
  app: Schema.String,
  kind: Schema.String,
  id: Schema.String,
  revision: Schema.Int,
  title: Schema.String,
  link: Schema.String
})

/**
 * A source with the quoted text that fit the byte and token budget.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Citation = Schema.Struct({ ...Source.fields, text: Schema.String })

/**
 * Retrieved citations and the index model that ranked them, or null for lexical search.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Retrieval = Schema.Struct({ citations: Schema.Array(Citation), model: Schema.NullOr(Schema.String) })

/**
 * A grounded generation with the sources it was given. The quoted text stays on the server.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Grounded = Schema.Struct({ result: Generation, citations: Schema.Array(Source) })
