/**
 * The error policy every feature write shares.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import { HttpClientError } from "effect/http"
import { Reactivity } from "effect/reactivity"

/**
 * Invalidate `keys` after the write succeeds. Transport and decode failures become defects, as in
 * `AtomHttpApi.mutation`, so the typed error channel holds only the endpoint's declared errors.
 *
 * ```ts
 * import { EnvoyosApiClient } from "@envoyos/client/Atoms"
 * import { queryKeys } from "@envoyos/client/QueryKeys"
 * import { Effect } from "effect"
 * import { Atom } from "effect/reactivity"
 * import { endpointWrite } from "./atoms/endpointWrite.ts"
 *
 * export const retryRun = Atom.family((id: string) =>
 *   EnvoyosApiClient.runtime.fn<{ readonly key: string }>()(
 *     Effect.fnUntraced(function*({ key }) {
 *       const client = yield* EnvoyosApiClient
 *       return yield* client.execution.retry({ params: { id }, payload: { key } }).pipe(
 *         endpointWrite(queryKeys.runs.changed(id))
 *       )
 *     })
 *   ).pipe(Atom.setIdleTTL(0))
 * )
 * ```
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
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
