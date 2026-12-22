/**
 * The generated `web/src/lib/endpointWrite.ts`: the error policy every write shares.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `lib/endpointWrite.ts`.
 * @internal
 */
export const endpointWrite = `import { Effect, Schema } from "effect"
import { HttpClientError } from "effect/http"
import { Reactivity } from "effect/reactivity"

// Refresh the queries under \`keys\` after the write succeeds. Transport and decode failures become defects, so the
// error channel holds only the failures the endpoint declares.
export const endpointWrite =
  (keys: Reactivity.KeysInput) =>
  <A, E, R>(
    effect: Effect.Effect<A, E | HttpClientError.HttpClientError | Schema.SchemaError, R>
  ): Effect.Effect<A, Exclude<E, HttpClientError.HttpClientError | Schema.SchemaError>, R | Reactivity.Reactivity> =>
    effect.pipe(
      Effect.catchIf(
        (error): error is HttpClientError.HttpClientError | Schema.SchemaError =>
          HttpClientError.isHttpClientError(error) || Schema.isSchemaError(error),
        Effect.die
      ),
      Reactivity.mutation(keys)
    )
`
