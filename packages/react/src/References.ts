/**
 * Reference resolution in the browser: one keyed atom per reference, batched into requests of up to 50, and the chip
 * state each answer maps to. Rendering belongs to the app, for example with `@envoyos/ui/reference-chip`.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@effect/atom-react"
import { maxReferences, references as referencesGroup, type Resolution } from "@envoyos/sdk/References"
import type { Reference } from "@envoyos/sdk/Resource"
import { Effect, Exit, Request, RequestResolver, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApi, HttpApiClient } from "effect/http-api"
import { AsyncResult, Atom } from "effect/reactivity"

import { httpRuntime } from "./Runtime.tsx"

// A resolver left a reference without an answer. The chips read it as unavailable.
class ResolutionError extends Schema.TaggedError<ResolutionError>()("ResolutionError", {
  reason: Schema.Literal("Unanswered")
}) {}

// Keyed by the reference's fields, so every chip for one record reads one atom and each answer finds its chip.
const keyOf = (reference: Reference) => JSON.stringify([reference.app, reference.kind, reference.id])

/**
 * Resolves a batch of up to 50 references. Each answer echoes its `reference`, which matches it to its chip, so the
 * order of the answers does not matter. An app's frontend passes {@link appResolve}; Home and Console
 * pass a call to `/system/references/resolve`; a preview passes fixtures.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Resolve<E> = (
  references: ReadonlyArray<Reference>
) => Effect.Effect<ReadonlyArray<Resolution>, E, HttpClient.HttpClient>

/**
 * What a chip shows for one reference: `loading` until the answer arrives, `unavailable` when the request failed,
 * and otherwise the resolution's state with its title, app and link.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ReferenceView {
  readonly state: "loading" | Resolution["state"]
  readonly title?: string | undefined
  readonly app?: string | undefined
  readonly icon?: string | undefined
  readonly href?: string | undefined
  readonly stale?: boolean | undefined
}

/**
 * Maps an atom result to what a chip shows. A failed request reads as `unavailable`, never as `missing`.
 * @stability unstable
 * @category conversions
 * @since 0.0.1
 */
export const view = (result: AsyncResult.AsyncResult<Resolution, unknown>): ReferenceView => {
  if (AsyncResult.isInitial(result)) return { state: "loading" }
  if (AsyncResult.isFailure(result)) return { state: "unavailable" }

  const { state, title, app, url, stale } = result.value
  return { state, title, app: app.name, icon: app.icon, href: url, stale }
}

/**
 * The keyed reference atoms of one grant, from {@link make}.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ReferenceAtoms<E> {
  readonly atom: (reference: Reference) => Atom.Atom<AsyncResult.AsyncResult<Resolution, E>>
}

/**
 * Builds the reference atoms for one grant. Concurrent lookups made within 10 ms share one request, split into batches
 * of 50. Each reference is a keyed family member, so every chip for the same record reads one answer. An answer
 * stays for 15 seconds after its last reader goes, matching Core's cache, and is read again when the window regains
 * focus, so a failed answer recovers.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = <E>(resolve: Resolve<E>): ReferenceAtoms<E> => {
  class Lookup extends Request.Class<{ readonly reference: Reference }, Resolution, E, HttpClient.HttpClient> {}

  const resolver = RequestResolver.make<Lookup>((entries) =>
    resolve(entries.map((entry) => entry.request.reference)).pipe(
      Effect.provideContext(entries[0].context),
      Effect.exit,
      Effect.map((exit) => {
        const answers = Exit.map(exit, (items) => new Map(items.map((item) => [keyOf(item.reference), item])))

        entries.forEach((entry) => {
          const answer = Exit.map(answers, (byKey) => byKey.get(keyOf(entry.request.reference)))
          entry.completeUnsafe(
            Exit.isSuccess(answer) && answer.value === undefined
              ? Exit.die(new ResolutionError({ reason: "Unanswered" }))
              : answer as never
          )
        })
      })
    )
  ).pipe(RequestResolver.setDelay("10 millis"), RequestResolver.batchN(maxReferences))

  const family = Atom.family((key: string) => {
    const [app, kind, id] = JSON.parse(key) as [string, string, string]

    return httpRuntime.atom(Effect.request(new Lookup({ reference: { app, kind, id } }), resolver)).pipe(
      Atom.setIdleTTL("15 seconds"),
      Atom.refreshOnWindowFocus
    )
  })

  return { atom: (reference) => family(keyOf(reference)) }
}

/**
 * Reads what a chip shows for one reference from atoms built by {@link make}.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useReference<E>(atoms: ReferenceAtoms<E>, reference: Reference): ReferenceView {
  return view(useAtomValue(atoms.atom(reference)))
}

/**
 * Resolves through the app's own backend at `/api/envoyos/references/resolve`, which `@envoyos/runtime/References`
 * serves with the signed-in session. `csrf` is the session's CSRF proof.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const appResolve = (options: { readonly baseUrl: string; readonly csrf: string }): Resolve<unknown> =>
  Effect.fnUntraced(function*(references) {
    const client = yield* HttpApiClient.make(HttpApi.make("application").add(referencesGroup), {
      baseUrl: options.baseUrl,
      transformClient: HttpClient.mapRequest(HttpClientRequest.setHeader("x-csrf", options.csrf))
    })
    const { items } = yield* client.references.resolve({ payload: { references: [...references] } })

    return items
  })
