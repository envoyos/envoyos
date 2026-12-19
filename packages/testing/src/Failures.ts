/**
 * Assert that an effect fails with one expected typed failure, named by tag and fields.
 * @stability unstable
 * @since 0.0.1
 */
import { Data, Effect, Equal, Predicate } from "effect"
import { dual } from "effect/Function"

/**
 * The failure a test expects. A tagged failure is named by its `_tag` plus any of its fields. A string failure is
 * named by the exact string or a pattern.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FailurePattern<E> = E extends string ? string | RegExp
  : E extends { readonly _tag: string } ?
    { readonly _tag: E["_tag"] } & { readonly [K in Exclude<keyof E, "_tag">]?: E[K] }
  : never

/**
 * The failures in `E` that a pattern can match: the members with the pattern's tag, or every string failure.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Matching<E, P> = P extends { readonly _tag: infer Tag } ? Extract<E, { readonly _tag: Tag }>
  : Extract<E, string>

/**
 * The type a misspelled or impossible pattern produces in place of an effect, so `yield*` on it fails to compile.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PatternMismatch<P, E> {
  readonly "Pattern does not name a failure of this effect": P
  readonly failures: E
}

/**
 * Raised as a defect when the effect succeeds or fails with a different failure. `expected` and `actual` let the
 * test runner print both values.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class FailureMismatch extends Data.TaggedError("FailureMismatch")<{
  readonly message: string
  readonly expected: unknown
  readonly actual: unknown
}> {}

/**
 * Run the effect and require a typed failure that matches `pattern`. Succeeds with the matched failure so the
 * test can assert more fields. Dies with `FailureMismatch` when the effect succeeds or fails differently. Defects
 * and interruptions pass through unchanged.
 * @example
 * ```ts
 * import { expectFailure } from "@envoyos/testing/Failures"
 *
 * // yield* requestSetup(input).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
 * ```
 * @stability unstable
 * @category assertions
 * @since 0.0.1
 */
export const expectFailure: {
  <const P>(
    pattern: P
  ): <A, E, R>(
    self: Effect.Effect<A, E, R>
  ) => [P] extends [FailurePattern<E>] ? Effect.Effect<Matching<E, P>, never, R> : PatternMismatch<P, E>
  <A, E, R, const P>(
    self: Effect.Effect<A, E, R>,
    pattern: P
  ): [P] extends [FailurePattern<E>] ? Effect.Effect<Matching<E, P>, never, R> : PatternMismatch<P, E>
} = dual(2, <A, E, R>(self: Effect.Effect<A, E, R>, pattern: unknown) =>
  Effect.matchEffect(self, {
    onSuccess: (actual) =>
      Effect.die(
        new FailureMismatch({ message: "Expected a failure, but the effect succeeded", expected: pattern, actual })
      ),
    onFailure: (actual) =>
      matches(actual, pattern)
        ? Effect.succeed(actual)
        : Effect.die(
          new FailureMismatch({ message: "The effect failed with a different failure", expected: pattern, actual })
        )
  }))

function matches(actual: unknown, pattern: unknown): boolean {
  if (pattern instanceof RegExp) {
    return Predicate.isString(actual) && new RegExp(pattern.source, pattern.flags.replace("g", "")).test(actual)
  }

  if (Predicate.isString(pattern)) {
    return actual === pattern
  }

  if (!Predicate.isObject(pattern) || !Predicate.isObject(actual)) {
    return false
  }

  return Object.entries(pattern).every(([key, expected]) =>
    Predicate.hasProperty(actual, key) && Equal.equals(actual[key], expected)
  )
}
