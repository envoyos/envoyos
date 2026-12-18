/**
 * Retrieval limits, model-index changes and repeatable model comparisons.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { privacy, request } from "./AI.ts"

const name = Schema.NonEmptyString.check(Schema.isMaxLength(128))

/**
 * A bounded query with optional semantic retrieval.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const query = Schema.Struct({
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
export const index = Schema.Struct({
  profile: name,
  revision: Schema.Int.check(Schema.isGreaterThan(0)),
  privacy,
  dimension: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 16000 })),
  batch: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 }))
})

/**
 * Evaluations are owner-initiated and require a per-call ceiling.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const evaluation = Schema.Struct({
  consent: Schema.Literal(true),
  pinnedProfile: Schema.optionalKey(name),
  app: name,
  profiles: Schema.Array(name).check(Schema.isBetweenLength(1, 5)),
  maxCost: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000000000 })),
  cases: Schema.Array(Schema.Struct({
    name,
    input: request,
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
export const grounded = Schema.Struct({ input: request, retrieve: query })
