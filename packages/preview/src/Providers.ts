/**
 * Fake provider apps for a preview, keyed by the contract `envoyos app contract` generated. A preview server that
 * would call another app reads `Providers` instead of Core: `apps` answers `Apps.call`, `resolve` answers reference
 * chips, `events` answers `Events.read` and `search` answers `Search.query`. Nothing reaches the network. A call that
 * names an app no fake stands for fails with `UnregisteredProvider`, so a missing fake shows instead of a silent gap.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type Caller,
  type Contract,
  type Fake,
  fake,
  type Handlers,
  simulate,
  type SimulationError
} from "@envoyos/sdk/Contracts"
import type { EventDelivery, EventPage, EventQuery } from "@envoyos/sdk/Operations"
import type { Access, Resolution } from "@envoyos/sdk/References"
import { format, type Reference } from "@envoyos/sdk/Resource"
import type { Hits, Query } from "@envoyos/sdk/Search"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"

/**
 * A preview asked a provider app that no fake stands for. Register it with `provide`.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UnregisteredProvider
  extends Schema.TaggedError<UnregisteredProvider>("@envoyos/preview/Providers/UnregisteredProvider")(
    "UnregisteredProvider",
    { app: Schema.String }
  )
{
  override get message() {
    return "No preview provider stands for " + this.app + ". Register one with Providers.provide."
  }
}

/**
 * One record a fake provider holds. References resolve to it, and search finds it by its title or snippet. `access`
 * defaults to `read`, and `url` to the record's `envoyos://` reference.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Item {
  readonly kind: string
  readonly id: string
  readonly title: string
  readonly snippet?: string | undefined
  readonly url?: string | undefined
  readonly access?: typeof Access.Type | undefined
}

/**
 * What a fake provider answers: the handlers of its contract's operations, the records its references and search
 * reach, and the events it published. `name` and `icon` are what a reference chip shows, the manifest id by default.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Simulation<C extends Contract, R = never> {
  readonly name?: string | undefined
  readonly icon?: string | undefined
  readonly operations?: Handlers<C, R> | undefined
  readonly items?: ReadonlyArray<Item> | undefined
  readonly events?: ReadonlyArray<EventDelivery> | undefined
}

/**
 * One registered fake, from `provide`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Provider<R = never> {
  readonly app: string
  readonly fake: Fake<R>
  readonly name: string
  readonly icon?: string | undefined
  readonly items: ReadonlyArray<Item>
  readonly events: ReadonlyArray<EventDelivery>
}

/**
 * Registers a fake for the provider `contract` describes. Give every registration to `layer`.
 *
 * ```ts
 * Providers.layer([
 *   Providers.provide(Notes, {
 *     name: "Notes",
 *     operations: { create_note: { v1: ({ title }) => Effect.succeed({ id: "note-1", title }) } },
 *     items: [{ kind: "note", id: "note-1", title: "Groceries" }]
 *   })
 * ])
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const provide = <const C extends Contract, R = never>(
  contract: C,
  simulation: Simulation<C, R>
): Provider<R> => ({
  app: contract.app,
  fake: fake(contract, simulation.operations ?? {}),
  name: simulation.name ?? contract.app,
  icon: simulation.icon,
  items: simulation.items ?? [],
  events: simulation.events ?? []
})

/**
 * The preview's stand-ins for the calls an app's backend makes to other apps through Core.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Shape {
  readonly apps: Caller<UnregisteredProvider | SimulationError>
  readonly resolve: (
    references: ReadonlyArray<Reference>
  ) => Effect.Effect<ReadonlyArray<Resolution>, UnregisteredProvider>
  readonly events: (query: typeof EventQuery.Type) => Effect.Effect<typeof EventPage.Type, UnregisteredProvider>
  readonly search: (query: typeof Query.Type) => Effect.Effect<typeof Hits.Type, UnregisteredProvider>
}

/**
 * The registered fake providers.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Providers extends Context.Service<Providers, Shape>()("@envoyos/preview/Providers") {}

// A cursor is the position after the last event read, so a page never skips or repeats one.
const cursor = (position: number) => "p" + position

const position = (after: string | undefined) => after === undefined ? 0 : Number(after.slice(1)) || 0

/**
 * Serves `Providers` from `providers`. A handler's requirements come from the layer's context, so a handler may read
 * the preview's `Store`. Each call answers at once: an operation's run is `succeeded` or `failed` in the first answer,
 * the owner may see every record unless its `access` says otherwise, and search matches titles and snippets without
 * regard to case.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = <R = never>(providers: ReadonlyArray<Provider<R>>): Layer.Layer<Providers, never, R> =>
  Layer.effect(
    Providers,
    Effect.gen(function*() {
      const context = yield* Effect.context<R>()
      const registered = new Map(providers.map((provider) => [provider.app, provider]))
      const simulated = yield* simulate(
        providers.map((provider) => provider.fake),
        (app) => new UnregisteredProvider({ app })
      )

      const lookup = (app: string) => {
        const provider = registered.get(app)

        return provider ? Effect.succeed(provider) : Effect.fail(new UnregisteredProvider({ app }))
      }

      const apps: Shape["apps"] = {
        call: (provider, name, version, input, options) =>
          Effect.provideContext(simulated.call(provider, name, version, input, options), context),
        inspect: (run, output) => Effect.provideContext(simulated.inspect(run, output), context),
        cancel: (run) => Effect.provideContext(simulated.cancel(run), context)
      }

      const resolve: Shape["resolve"] = (references) =>
        Effect.forEach(references, (reference) =>
          Effect.map(lookup(reference.app), (provider): Resolution => {
            const app = provider.icon === undefined
              ? { name: provider.name }
              : { name: provider.name, icon: provider.icon }
            const item = provider.items.find(({ kind, id }) => kind === reference.kind && id === reference.id)
            const access = item?.access ?? "read"

            if (!item) return { reference, state: "missing", app, access: "none" }
            if (access === "none") return { reference, state: "denied", app, access }

            return { reference, state: "ok", app, access, title: item.title, url: item.url ?? format(reference) }
          }))

      const events: Shape["events"] = Effect.fnUntraced(function*(query) {
        yield* Effect.forEach(query.topics, ({ app }) => lookup(app), { discard: true })

        const matching = providers.flatMap((provider) => provider.events).filter((event) =>
          query.topics.some(({ app, topic, version }) =>
            event.app === app && event.topic === topic && event.version === version
          )
        ).sort((left, right) => left.occurred - right.occurred)

        const start = position(query.after)
        const items = matching.slice(start, start + (query.limit ?? 50))
        const end = start + items.length

        return { items, next: end === 0 && query.after === undefined ? null : cursor(end), more: end < matching.length }
      })

      const search: Shape["search"] = Effect.fnUntraced(function*(query) {
        yield* Effect.forEach(query.kinds ?? [], ({ app }) => lookup(app), { discard: true })

        const text = query.query.toLowerCase()
        const found = providers.flatMap((provider) =>
          provider.items.flatMap((item) => {
            const reference = { app: provider.app, kind: item.kind, id: item.id }
            const scoped = !query.kinds ||
              query.kinds.some(({ app, kind }) => app === provider.app && kind === item.kind)
            const matches = (item.title + " " + (item.snippet ?? "")).toLowerCase().includes(text)

            return scoped && matches && item.access !== "none"
              ? [{ reference, title: item.title, snippet: item.snippet ?? "", url: item.url ?? format(reference) }]
              : []
          })
        )
        const offset = query.offset ?? 0

        return { items: found.slice(offset, offset + (query.limit ?? 20)) }
      })

      return Providers.of({ apps, resolve, events, search })
    })
  )
