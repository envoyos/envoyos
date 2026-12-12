/**
 * A registry per authenticated operator or isolated local scenario.
 * @stability unstable
 * @since 0.0.1
 */
import { apiConnectionAtom, EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { createRuntime, session } from "@envoyos/react/Runtime"
import { Data, Effect, Predicate } from "effect"
import { Atom, Reactivity } from "effect/reactivity"

import { change } from "../atoms/commands.ts"
import { inspect } from "../atoms/details.ts"
import { queries } from "../atoms/pages.ts"
import type { Change } from "../features/records/model/actions.ts"
import type { Entry, View } from "../features/records/model/records.ts"

class RouteKey extends Data.Class<View> {}

interface Source {
  list: (view: View, get: Atom.AtomContext) => Effect.Effect<ReadonlyArray<Entry>, unknown>
  detail: (view: View, get: Atom.AtomContext) => Effect.Effect<ReadonlyArray<Entry>, unknown>
  write: (input: Change, get: Atom.FnContext) => Effect.Effect<unknown, unknown>
  connection?: { origin: string; csrf: string }
  refresh?: Atom.AtomResultFn<void, void, never>
}

/**
 * Keep preview state and authenticated queries in separate registries.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function bind(principal: string, grantRevision: string, source: Source) {
  const runtime = createRuntime({ app: "system", principal, grantRevision })
  const { registry } = runtime

  if (source.connection) registry.set(apiConnectionAtom, source.connection)

  const protect = <A>(work: Effect.Effect<A, unknown>) => work.pipe(Effect.tapError((error) => Effect.sync(() => {
    if (Predicate.isObject(error) && error._tag === "Unauthorized") runtime.revoke()
  })))

  function collection(resource: string, read: Source["list"]) {
    const family = Atom.family((view: View) => {
      const atom = Atom.make((get) => protect(read(view, get)))
      return {
        registry,
        atom,
        app: "system",
        resource,
        invalidate() {
          if (source.refresh) registry.set(source.refresh, undefined)
          else registry.refresh(atom)
        }
      }
    })
    return (view: View) => family(new RouteKey(view))
  }

  const command = {
    registry,
    atom: Atom.fn<Change>()((input, get) => protect(source.write(input, get))).pipe(Atom.setIdleTTL(0))
  }

  return { runtime, command, list: collection("pages", source.list), detail: collection("details", source.detail) }
}

/**
 * Bind endpoint atoms only after the owner session is verified.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const connect = Effect.fnUntraced(function*(origin: string) {
  const { actor, csrf } = yield* session(origin + "/system")
  if (actor.kind !== "owner") return yield* Effect.fail("denied")

  return bind(actor.id, "owner", {
    connection: { origin, csrf },
    list: (view, get) => queries[view.page](view, get),
    detail: inspect,
    write: (input, get) => change(get, input),
    refresh: EnvoyosApiClient.runtime.fn<void>()(() => Reactivity.invalidate(queryKeys.reconnect))
  })
})
