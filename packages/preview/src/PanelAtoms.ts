/**
 * The panel's view of the preview, as atoms. `connect` captures the tab's services once; the panel sets the result on
 * its registry as `previewAtom`, and every section reads the world and the settings, and changes them, through the
 * atoms here.
 * @stability unstable
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import type * as KeyValueStore from "effect/persistence/KeyValueStore"
import * as Atom from "effect/reactivity/Atom"

import * as Activation from "./Activation.ts"
import type * as Network from "./Network.ts"
import * as Passkeys from "./Passkeys.ts"
import type * as Settings from "./Settings.ts"
import * as Store from "./Store.ts"

/**
 * A session the app's simulated server understands, with its label.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Session {
  readonly value: string
  readonly label: string
}

/**
 * Everything the panel needs, with its services already provided.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Preview {
  readonly store: Store.Shape
  readonly activation: Activation.Shape
  readonly areas: ReadonlyArray<Network.Area>
  readonly sessions: ReadonlyArray<Session>
  readonly passkeys: Effect.Effect<ReadonlyArray<Passkeys.SoftCredential>>
  readonly switchTo: (scenario: string) => Effect.Effect<void>
  readonly leave: Effect.Effect<void>
}

/**
 * Capture the tab's services for the panel. `areas` comes from `Network.areas(api)`; `sessions` lists the sessions
 * the app's server handles, in the order the panel offers them. An app with no `Passkeys` authenticator, such as one no
 * ceremony reaches, shows none.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const connect = Effect.fnUntraced(function*(options: {
  readonly areas: ReadonlyArray<Network.Area>
  readonly sessions: ReadonlyArray<Session>
}) {
  const store = yield* Store.Store
  const activation = yield* Activation.Activation
  const passkeys = yield* Effect.serviceOption(Passkeys.Passkeys)
  const context = yield* Effect.context<Activation.Activation | KeyValueStore.KeyValueStore>()

  return {
    store,
    activation,
    areas: options.areas,
    sessions: options.sessions,
    passkeys: Option.match(passkeys, { onNone: () => Effect.succeed([]), onSome: (service) => service.credentials }),
    switchTo: (scenario) => Effect.provideContext(Activation.switchTo(scenario), context),
    leave: Activation.leave
  } satisfies Preview
})

const required = (preview: Preview | null) => {
  if (!preview) throw new Error("Render the preview panel with a connected preview")

  return preview
}

/**
 * The connected preview. `Panel` sets it on its own registry.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const previewAtom = Atom.make<Preview | null>(null).pipe(Atom.keepAlive)

/**
 * The world, its revision and its log, live.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const stateAtom: Atom.Atom<Store.State<unknown>> = Atom.subscriptionRef((get) =>
  required(get(previewAtom)).store.state
)

/**
 * The panel settings, live.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const settingsAtom: Atom.Atom<Settings.Settings> = Atom.subscriptionRef((get) =>
  required(get(previewAtom)).store.settings
)

/**
 * Dispatch a logged action by its entry, for example `dispatch(failRun("run-1"))`. Each key, usually the entry as
 * JSON, keeps its own result, so a control shows only its own refusal with the error the action declared.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const dispatchAtom = Atom.family((_key: string) =>
  Atom.fn((entry: Store.Entry, get) => required(get(previewAtom)).store.dispatch(entry))
)

/**
 * Change the settings. It takes a patch, not an update function, because an atom setter calls a function it is given
 * with the atom's current value. Each patch applies to the settings as they are when it runs.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const configureAtom = Atom.fn((patch: Partial<Settings.Settings>, get) =>
  required(get(previewAtom)).store.configure((current) => ({ ...current, ...patch }))
)

/**
 * Forget every action and start the scenario again.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const resetAtom = Atom.fn((_: void, get) => required(get(previewAtom)).store.reset)

/**
 * Switch to another scenario, or leave preview with `null`. Both load the page again.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const switchAtom = Atom.fn((scenario: string | null, get) => {
  const preview = required(get(previewAtom))

  return scenario === null ? preview.leave : preview.switchTo(scenario)
})

/**
 * The passkeys the software authenticator holds. Refresh it after a ceremony.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const passkeysAtom = Atom.make((get) => required(get(previewAtom)).passkeys)

/**
 * The current world. `World` must be the type the store was built with.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const worldOf = <World>(state: Store.State<unknown>) => state.world as World
