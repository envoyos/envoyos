/**
 * Page atoms that combine several telemetry reads.
 * @stability unstable
 * @since 0.0.1
 */
import type { Effect } from "effect"
import { type AsyncResult, Atom } from "effect/reactivity"

/**
 * Build a page model from `sources`. Refresh refetches the sources, so the shell's Refresh and Retry reach the
 * network, and the model rebuilds when any of them changes.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function fromSources<A, E>(
  sources: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>>,
  build: (get: Atom.AtomContext) => Effect.Effect<A, E>
): Atom.Atom<AsyncResult.AsyncResult<A, E>> {
  const model = Atom.make(build)

  return Atom.readable((get) => get(model), (refresh) => {
    for (const source of sources) refresh(source)
  })
}
