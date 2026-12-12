import { apiConnectionAtom } from "@envoyos/client/Atoms"
import { createRuntime } from "@envoyos/react/Runtime"
import { Effect } from "effect"
import { type AsyncResult, type Atom, AtomRegistry } from "effect/reactivity"
import { apiOrigin } from "./api/origins.ts"

export let browserRegistry: AtomRegistry.AtomRegistry
let grant: ReturnType<typeof createRuntime>

/** The static router and its loaders live for exactly one grant. */
export function bind(principal: string, token: string) {
  grant = createRuntime({ app: "tide", principal, grantRevision: crypto.randomUUID() })
  browserRegistry = grant.registry
  browserRegistry.set(apiConnectionAtom, { origin: apiOrigin, csrf: token })

  return grant.Boundary
}

export const preload = (atoms: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>>) =>
  Effect.forEach(atoms, (atom) => AtomRegistry.getResult(browserRegistry, atom).pipe(Effect.exit), {
    concurrency: "unbounded",
    discard: true
  }).pipe(Effect.timeoutOption("1 second"), Effect.asVoid, Effect.runPromise)

export const leaveSession = (path: string): void => {
  grant.revoke()
  window.location.replace(path)
}
