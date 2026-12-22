/**
 * The generated `web/src/preview/install.ts`: the scenario's store and in-page server, and how the app's registry
 * reaches them.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/install.ts`, which activates the preview.
 * @internal
 */
export const install = `import * as Activation from "@envoyos/preview/Activation"
import * as Live from "@envoyos/preview/Live"
import * as Network from "@envoyos/preview/Network"
import * as PanelAtoms from "@envoyos/preview/PanelAtoms"
import * as Passkeys from "@envoyos/preview/Passkeys"
import * as Store from "@envoyos/preview/Store"
import * as Transport from "@envoyos/preview/Transport"
import { Effect, Layer, Scope, Stream, SubscriptionRef } from "effect"
import { KeyValueStore } from "effect/persistence"
import { type AtomRegistry, Reactivity } from "effect/reactivity"

import { application } from "../../../app.ts"
import { Api } from "../../../shared/Api.ts"
import { noteKeys } from "../features/notes/atoms/notes.ts"
import { apiConnectionAtom, NotesApiClient, previewOrigin } from "../lib/api.ts"
import { notesActions } from "./actions/notes.ts"
import { sharingActions } from "./actions/sharing.ts"
import { castOf, isScenario, type Scenario, scenarios } from "./cast.ts"
import { sessions } from "./handlers/access.ts"
import { server } from "./handlers/server.ts"
import { makeWorld, type World } from "./world/world.ts"

export const actions = [...notesActions, ...sharingActions]

export const store = (scenario: Scenario, options: { readonly now?: number } = {}) =>
  Store.layer({
    app: application.id,
    scenario,
    world: (now) => makeWorld(castOf(scenario), now),
    actions,
    session: "owner",
    now: options.now
  })

// The scenario's preview without its storage: the browser keeps it in session storage, tests in memory.
export const preview = (scenario: Scenario, options: { readonly now?: number } = {}) =>
  Transport.layer(Api, server).pipe(Layer.provideMerge(store(scenario, options)))

const noteKeysOf = (id: string) => [...noteKeys.list, ...noteKeys.detail(id), "shares:" + id]

// The keys a hint makes stale. A refresh, or a hint this list does not name, makes every key stale.
const staleKeys = (resource: string | undefined, id: string | undefined, world: World) => {
  if (resource === "note" && id) return noteKeysOf(id)
  if (resource === "workspace") return noteKeys.workspace
  if (resource === "reminders") return noteKeys.reminders

  return [...noteKeys.workspace, ...noteKeys.reminders, ...world.notes.flatMap((note) => noteKeysOf(note.id))]
}

const invalidateAtom = NotesApiClient.runtime.fn((keys: ReadonlyArray<string>) => Reactivity.invalidate(keys))

// Point the app's registry at the in-page server. The starter has no live stream of its own, so preview follows
// the simulated one: a hint refreshes the queries it names, and a signed-out stream closes the app.
export const install = Effect.fnUntraced(function*(
  registry: AtomRegistry.AtomRegistry,
  options: { readonly workspace: string | null; readonly revoke: () => void }
) {
  const { fetch } = yield* Transport.Transport
  const current = yield* Store.Store

  registry.set(apiConnectionAtom, { workspace: options.workspace, fetch })
  registry.mount(invalidateAtom)

  yield* Live.subscribe(current, { baseUrl: previewOrigin, app: application.id }).pipe(
    Stream.runForEach((message) =>
      Effect.sync(() => {
        if ("revoked" in message) return options.revoke()

        const world = PanelAtoms.worldOf<World>(SubscriptionRef.getUnsafe(current.state))
        const hint = "resource" in message ? message : undefined
        registry.set(invalidateAtom, staleKeys(hint?.resource, hint?.id, world))
      })
    ),
    Effect.forkDetach
  )

  return yield* PanelAtoms.connect({ areas: Network.areas(Api, { notes: "Notes", sharing: "Sharing" }), sessions })
})

// Build the tab's preview once and keep it for the life of the page, then install it on the app's registry.
export const startPreview = Effect.fnUntraced(function*(
  requested: string,
  registry: AtomRegistry.AtomRegistry,
  options: { readonly workspace: string | null; readonly revoke: () => void }
) {
  const scenario = isScenario(requested) ? requested : "typical"
  const layer = Layer.mergeAll(
    Passkeys.layer({ origin: location.origin }),
    Activation.layer({ app: application.id, scenario, scenarios })
  ).pipe(
    Layer.provideMerge(preview(scenario)),
    Layer.provideMerge(KeyValueStore.layerStorage(() => sessionStorage))
  )
  const context = yield* Layer.buildWithScope(layer, yield* Scope.make())

  return yield* install(registry, options).pipe(Effect.provideContext(context))
})
`
