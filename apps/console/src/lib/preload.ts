/**
 * Start a route's reads before its component mounts.
 * @stability unstable
 * @since 0.0.1
 */
import { Predicate } from "effect"
import type { Atom, AtomRegistry } from "effect/reactivity"

const TypeId = "~console/Preload"

/**
 * The loader data of a route that owns its reads. The shell's Refresh button refreshes these atoms.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Preloaded {
  readonly [TypeId]: ReadonlyArray<Atom.Atom<unknown>>
}

/**
 * Start each atom without waiting for it, so navigation never blocks on the network. The screen reads the same atoms
 * and shows its own pending and failure states. The registry keeps an unmounted result for its idle TTL
 * (30 seconds), so the screen finds it.
 *
 * ```ts
 * export const Route = createFileRoute("/_app/runs/$runId")({
 *   staticData: { page: "runs", ownsData: true },
 *   loader: ({ context, params }) => preload(context.registry, runAtom(params.runId)),
 *   pendingComponent: RunSkeleton,
 *   errorComponent: RouteFailure,
 *   component: RunScreen
 * })
 * ```
 * @stability unstable
 * @category loaders
 * @since 0.0.1
 */
export function preload(registry: AtomRegistry.AtomRegistry, ...atoms: ReadonlyArray<Atom.Atom<unknown>>): Preloaded {
  for (const atom of atoms) registry.get(atom)

  return { [TypeId]: atoms }
}

/**
 * Refresh the atoms a route preloaded. Loader data from a route without `preload` is ignored.
 * @stability unstable
 * @category loaders
 * @since 0.0.1
 */
export function refreshPreloaded(registry: AtomRegistry.AtomRegistry, data: unknown) {
  if (!isPreloaded(data)) return

  for (const atom of data[TypeId]) registry.refresh(atom)
}

function isPreloaded(data: unknown): data is Preloaded {
  return Predicate.hasProperty(data, TypeId)
}
