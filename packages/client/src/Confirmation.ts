/**
 * Asks the owner to confirm who they are when the server wants a recent sign-in, then sends the refused request
 * again. The caller only sees the final answer, so a form keeps its values and its pending state.
 * @stability unstable
 * @since 0.0.1
 */
import { Deferred, Effect, Predicate } from "effect"
import { HttpClient } from "effect/http"
import { Atom, AtomRef, type AtomRegistry } from "effect/reactivity"

/**
 * Whether the page can ask, and the question it shows. `waiting` counts the requests that wait for the answer.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Confirmation {
  readonly mounted: boolean
  readonly question: { readonly answer: Deferred.Deferred<boolean>; readonly waiting: number } | null
}

/**
 * The confirmation state of a registry's page. A page without the dialog never asks, so its requests fail with
 * `FreshSignInRequired` as the server sent it. The state is a reference, because the page also closes the question
 * after a revoked session disposed its registry.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const confirmationAtom = Atom.make(() => AtomRef.make<Confirmation>({ mounted: false, question: null })).pipe(
  Atom.keepAlive
)

// Requests refused together share one question. It closes when nobody waits for it any more.
const ask = (state: AtomRef.AtomRef<Confirmation>) =>
  Effect.suspend(() => {
    const { mounted, question } = state.value
    if (!mounted) return Effect.succeed(false)

    const { answer, waiting } = question ?? { answer: Deferred.makeUnsafe<boolean>(), waiting: 0 }
    state.set({ mounted, question: { answer, waiting: waiting + 1 } })

    return Deferred.await(answer).pipe(
      Effect.onInterrupt(() =>
        Effect.sync(() => {
          const current = state.value.question
          if (current?.answer !== answer) return

          const left = current.waiting - 1
          state.set({ ...state.value, question: left > 0 ? { answer, waiting: left } : null })
        })
      )
    )
  })

/**
 * Close the open question. `confirmed` sends every waiting request again; otherwise each keeps its refusal.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const settle = (state: AtomRef.AtomRef<Confirmation>, confirmed: boolean) => {
  const { question } = state.value
  if (!question) return

  state.set({ ...state.value, question: null })
  Deferred.doneUnsafe(question.answer, Effect.succeed(confirmed))
}

/**
 * Wrap a transport so a `FreshSignInRequired` answer asks the owner to confirm and sends the request once more.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const confirming = (registry: AtomRegistry.AtomRegistry) => (client: HttpClient.HttpClient) =>
  HttpClient.transform(client, (send) =>
    Effect.gen(function*() {
      const response = yield* send
      if (response.status !== 403) return response

      // The response keeps its body, so the caller can still read the refusal. A body that is not JSON is another 403.
      const refusal = yield* Effect.orElseSucceed(response.json, () => null)
      if (!Predicate.isTagged(refusal, "FreshSignInRequired")) return response

      return (yield* ask(registry.get(confirmationAtom))) ? yield* send : response
    }))
