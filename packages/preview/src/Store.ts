/**
 * The preview's world for one tab. Actions are pure transitions that return the live events they cause. Every
 * successful action joins a log that, with the panel settings, persists per scenario and replays on load, so a reload
 * keeps the state under review.
 * @stability unstable
 * @since 0.0.1
 */
import type { LiveMessage } from "@envoyos/sdk/Live"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as KeyValueStore from "effect/persistence/KeyValueStore"
import * as PubSub from "effect/PubSub"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import * as SubscriptionRef from "effect/SubscriptionRef"

import * as Settings from "./Settings.ts"

/**
 * One logged action: its name and its JSON arguments.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Entry = Schema.Struct({ name: Schema.String, args: Schema.Array(Schema.Json) })

/**
 * One logged action.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Entry = typeof Entry.Type

/**
 * A change production would announce on the live stream. The store adds the hint's `app` (the layer's `liveApp`
 * unless the event names one) and a `revision` that grows with every action, so the live client never drops it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Event {
  readonly resource: string
  readonly id: string
  readonly name: string
  readonly app?: string | undefined
}

/**
 * What a successful action leaves behind.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Change<World> {
  readonly world: World
  readonly events: ReadonlyArray<Event>
}

/**
 * A named, pure transition. Call it with its arguments to get the `Entry` the panel dispatches, or pass it to `act`.
 * Arguments are JSON so the log can persist them.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Action<World, Args extends ReadonlyArray<Schema.Json>, E> {
  (...args: Args): Entry
  readonly name: string
  readonly apply: (world: World, ...args: Args) => Result.Result<Change<World>, E>
}

/**
 * Any action over `World`, for the layer's registry.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
// oxlint-disable-next-line typescript/no-explicit-any -- a registry holds actions of every argument and error type
export type AnyAction<World> = Action<World, any, any>

/**
 * The world, how many actions built it, and the log that replays it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface State<World> {
  readonly world: World
  readonly revision: number
  readonly log: ReadonlyArray<Entry>
}

/**
 * The tab's store. `messages` carries the live hints actions cause, plus a `refresh` when an action names none or a
 * setting changes what the server answers. `now` is fixed for the tab, so replay rebuilds the same world.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Shape {
  readonly app: string
  readonly scenario: string
  readonly now: number
  readonly state: SubscriptionRef.SubscriptionRef<State<unknown>>
  readonly settings: SubscriptionRef.SubscriptionRef<Settings.Settings>
  readonly messages: PubSub.PubSub<typeof LiveMessage.Type>
  readonly dispatch: (entry: Entry) => Effect.Effect<unknown, unknown>
  readonly configure: (update: (settings: Settings.Settings) => Settings.Settings) => Effect.Effect<void>
  readonly reset: Effect.Effect<void>
}

/**
 * The tab's store.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Store extends Context.Service<Store, Shape>()("@envoyos/preview/Store") {}

/**
 * `act` or `dispatch` named an action the layer was not given, so a reload could not replay it.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UnknownAction extends Schema.TaggedError<UnknownAction>("@envoyos/preview/Store/UnknownAction")(
  "UnknownAction",
  { name: Schema.String }
) {}

/**
 * Define an action. `apply` must be pure: the same world and arguments give the same change, which is what makes
 * replay exact. Fail with the error the endpoint declares, such as `Conflict` or `Missing`.
 *
 * ```ts
 * const failRun = defineAction("runs.fail", (world: World, id: string) =>
 *   Result.map(findRun(world, id), (run) => ({
 *     world: setRun(world, { ...run, status: "failed" }),
 *     events: [{ resource: "run", id, name: "run.failed" }]
 *   })))
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const defineAction = <World, const Args extends ReadonlyArray<Schema.Json>, E = never>(
  name: string,
  apply: (world: World, ...args: Args) => Result.Result<Change<NoInfer<World>>, E>
): Action<World, Args, E> => {
  const entry = (...args: Args): Entry => ({ name, args })

  // A function's own `name` is read-only, so it is redefined rather than assigned.
  return Object.assign(Object.defineProperty(entry, "name", { value: name }), { apply })
}

/**
 * A successful change to `world` that announces `events`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const change = <World>(world: World, ...events: ReadonlyArray<Event>): Result.Result<Change<World>> =>
  Result.succeed({ world, events })

/**
 * Apply `action` to the world, log it and announce its events. Returns the new world. Write handlers call this, so an
 * API write survives a reload like a panel action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const act = <World, const Args extends ReadonlyArray<Schema.Json>, E>(
  action: Action<World, Args, E>,
  ...args: Args
): Effect.Effect<World, E, Store> => Store.use((store) => store.dispatch(action(...args))) as never

/**
 * The current world. `World` must be the type the layer was built with.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const read = <World>(): Effect.Effect<World, never, Store> =>
  Store.use((store) => SubscriptionRef.get(store.state)).pipe(Effect.map((state) => state.world as World))

/**
 * The current settings.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const settings: Effect.Effect<Settings.Settings, never, Store> = Store.use((store) =>
  SubscriptionRef.get(store.settings)
)

/**
 * Change the settings, for example `configure((current) => Settings.setNetwork(current, "runs", "slow"))`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const configure = (update: (settings: Settings.Settings) => Settings.Settings) =>
  Store.use((store) => store.configure(update))

/**
 * Options for `layer`. `world` builds the scenario's world from the tab's fixed `now`. `actions` lists every action
 * the app may act with. `session` is the scenario's starting session. `liveApp` is the hint `app` events carry by
 * default (`system` for Console). `now` fixes time, for tests; without it the tab keeps the time it first loaded.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Options<World> {
  readonly app: string
  readonly scenario: string
  readonly world: (now: number) => World
  readonly actions: ReadonlyArray<AnyAction<World>>
  readonly session: string
  readonly liveApp?: string | undefined
  readonly now?: number | undefined
}

/**
 * The prefix of every key the store writes for `app`. Activation uses it to forget a scenario.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const storagePrefix = (app: string) => "workspace:preview:" + app + ":"

const actionsKey = (scenario: string) => scenario + ":actions"
const settingsKey = (scenario: string) => scenario + ":settings"

const saved = <S extends Schema.Constraint>(store: KeyValueStore.SchemaStore<S>, key: string) =>
  store.get(key).pipe(
    Effect.catch((error) =>
      Effect.as(Effect.logWarning("Preview discarded unreadable saved state", key, error), Option.none())
    )
  )

const persist = (effect: Effect.Effect<void, KeyValueStore.KeyValueStoreError | Schema.SchemaError>) =>
  Effect.catch(effect, (error) => Effect.logWarning("Preview could not save its state", error))

type Applied<World> = readonly [
  Result.Result<{ readonly state: State<World>; readonly events: ReadonlyArray<Event> }, unknown>,
  State<unknown>
]

const changed = (before: Settings.Settings, after: Settings.Settings) =>
  JSON.stringify([before.network, before.session, before.toggles]) !==
  JSON.stringify([after.network, after.session, after.toggles])

/**
 * Build the tab's store: rebuild the world, replay the saved log and restore the saved settings. A saved entry whose
 * action no longer exists or no longer applies is dropped with a warning. Storage that cannot be read starts fresh.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = <World>(options: Options<World>): Layer.Layer<Store, never, KeyValueStore.KeyValueStore> =>
  Layer.effect(
    Store,
    Effect.gen(function*() {
      const storage = KeyValueStore.prefix(yield* KeyValueStore.KeyValueStore, storagePrefix(options.app))
      const log = KeyValueStore.toSchemaStore(storage, Schema.Array(Entry))
      const saving = KeyValueStore.toSchemaStore(storage, Settings.Settings)
      const time = KeyValueStore.toSchemaStore(storage, Schema.Number)

      const now = options.now ?? Option.getOrUndefined(yield* saved(time, "now")) ?? (yield* Clock.currentTimeMillis)
      if (options.now === undefined) yield* persist(time.set("now", now))

      const registry: ReadonlyMap<string, AnyAction<World>> = new Map(
        options.actions.map((action) => [action.name, action])
      )
      const liveApp = options.liveApp ?? options.app
      const initial = (): State<World> => ({ world: options.world(now), revision: 0, log: [] })

      const replayed = Option.getOrElse(yield* saved(log, actionsKey(options.scenario)), () => [])
      let start = initial()
      for (const entry of replayed) {
        const action = registry.get(entry.name)
        const result = action?.apply(start.world, ...entry.args)

        if (!result || Result.isFailure(result)) {
          yield* Effect.logWarning("Preview dropped a saved action that no longer applies", entry.name)
          continue
        }

        start = { world: result.success.world, revision: start.revision + 1, log: [...start.log, entry] }
      }
      if (start.log.length !== replayed.length) yield* persist(log.set(actionsKey(options.scenario), start.log))

      const restored = yield* saved(saving, settingsKey(options.scenario))
      const state = yield* SubscriptionRef.make<State<unknown>>(start)
      const settings = yield* SubscriptionRef.make(
        Option.getOrElse(restored, () => Settings.make(options.session))
      )
      const messages = yield* PubSub.unbounded<typeof LiveMessage.Type>()

      const announce = (events: ReadonlyArray<Event>, revision: number) =>
        events.length === 0
          ? PubSub.publish(messages, { refresh: true })
          : PubSub.publishAll(
            messages,
            events.map((event) => ({
              app: event.app ?? liveApp,
              resource: event.resource,
              id: event.id,
              name: event.name,
              revision
            }))
          )

      const dispatch = Effect.fnUntraced(function*(entry: Entry) {
        const action = registry.get(entry.name)
        if (!action) return yield* Effect.die(new UnknownAction({ name: entry.name }))

        // The log is saved while the state is held, so two actions can never save their logs out of order.
        const outcome = yield* SubscriptionRef.modifyEffect(state, (current): Effect.Effect<Applied<World>> => {
          const result = action.apply(current.world as World, ...entry.args)
          if (Result.isFailure(result)) return Effect.succeed([Result.fail(result.failure), current] as const)

          const next: State<World> = {
            world: result.success.world,
            revision: current.revision + 1,
            log: [...current.log, entry]
          }
          const applied = Result.succeed({ state: next, events: result.success.events })

          return Effect.as(persist(log.set(actionsKey(options.scenario), next.log)), [applied, next] as const)
        })

        if (Result.isFailure(outcome)) return yield* Effect.fail(outcome.failure)

        const { state: next, events } = outcome.success
        yield* announce(events, next.revision)

        return next.world
      })

      const configure = Effect.fnUntraced(function*(update: (settings: Settings.Settings) => Settings.Settings) {
        const [before, after] = yield* SubscriptionRef.modify(settings, (current) => {
          const next = update(current)
          return [[current, next] as const, next]
        })

        yield* persist(saving.set(settingsKey(options.scenario), after))
        if (changed(before, after)) yield* PubSub.publish(messages, { refresh: true })
      })

      const reset = Effect.gen(function*() {
        yield* SubscriptionRef.set(state, initial())
        yield* persist(storage.remove(actionsKey(options.scenario)))
        yield* PubSub.publish(messages, { refresh: true })
      })

      return Store.of({
        app: options.app,
        scenario: options.scenario,
        now,
        state,
        settings,
        messages,
        dispatch,
        configure,
        reset
      })
    })
  )

/**
 * The world's changes, starting with the current one.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const changes = <World>(): Stream.Stream<State<World>, never, Store> =>
  Stream.unwrap(Store.useSync((store) => SubscriptionRef.changes(store.state))) as never

/**
 * A `Clock` that reads the tab's fixed `now` when the store was built and moves forward in real time from there.
 * The simulated server runs on it, so `DateTime.now` in a handler agrees with the world. Sleeping uses real time.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layerClock: Layer.Layer<never, never, Store> = Layer.effect(
  Clock.Clock,
  Effect.gen(function*() {
    const store = yield* Store
    const real = yield* Clock.Clock
    const offset = store.now - real.currentTimeMillisUnsafe()
    const millis = () => real.currentTimeMillisUnsafe() + offset
    const nanos = () => BigInt(millis()) * BigInt(1_000_000)

    return {
      currentTimeMillisUnsafe: millis,
      currentTimeMillis: Effect.sync(millis),
      currentTimeNanosUnsafe: nanos,
      currentTimeNanos: Effect.sync(nanos),
      monotonicTimeNanosUnsafe: () => real.monotonicTimeNanosUnsafe(),
      monotonicTimeNanos: real.monotonicTimeNanos,
      sleep: (duration) => real.sleep(duration)
    }
  })
)
