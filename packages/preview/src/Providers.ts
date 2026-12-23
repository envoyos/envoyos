/**
 * Fake provider apps for a preview, keyed by the contract `envoyos app contract` generated. A preview server that
 * would call another app reads `Providers` instead of Core: `apps` answers `Apps.call`, `resolve` answers reference
 * chips, `events` answers `Events.read` and `search` answers `Search.query`. Nothing reaches the network. A call that
 * names an app no fake stands for fails with `UnregisteredProvider`, so a missing fake shows instead of a silent gap.
 * Given `links`, a call also needs the caller's link to the operation, as Core checks the grant.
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
import { RunId } from "@envoyos/sdk/Identifiers"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import type { EventDelivery, EventPage, EventQuery } from "@envoyos/sdk/Operations"
import type { Access, Resolution } from "@envoyos/sdk/References"
import { format, type Reference } from "@envoyos/sdk/Resource"
import type { Hits, Query } from "@envoyos/sdk/Search"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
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
 * The previewed app's link to one provider operation, in the state the owner left it. `allow` runs the call, `ask`
 * holds it for the owner's approval, and a `paused` or `revoked` link refuses it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Link {
  readonly provider: string
  readonly operation: string
  readonly mode: "allow" | "ask" | "paused" | "revoked"
}

/**
 * What `layer` checks besides the fakes. Without `links`, every call runs as if each link were granted.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Options {
  readonly links?: ReadonlyArray<Link> | undefined
}

/**
 * The preview's stand-ins for the calls an app's backend makes to other apps through Core.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Shape {
  readonly apps: Caller<UnregisteredProvider | SimulationError | ServiceError<"Denied">>
  readonly resolve: (
    references: ReadonlyArray<Reference>
  ) => Effect.Effect<ReadonlyArray<Resolution>, UnregisteredProvider>
  readonly events: (
    query: typeof EventQuery.Type
  ) => Effect.Effect<typeof EventPage.Type, UnregisteredProvider | ServiceError<"Invalid">>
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

// An unreadable cursor is `undefined`, so it never restarts the feed at its first event.
const position = (after: string | undefined) => {
  if (after === undefined) return 0

  const read = /^p(\d+)$/.exec(after)
  return read ? Number(read[1]) : undefined
}

// A held call is a run of its own, outside the fakes' runs, so its id comes from a range they never use.
const heldRun = (index: number) =>
  Schema.decodeUnknownSync(RunId)("00000000-0000-4000-9000-" + index.toString(16).padStart(12, "0"))

interface Held {
  readonly provider: string
  readonly name: string
  readonly version: number
  readonly key: string
  readonly run: RunId
  readonly status: "waiting_approval" | "cancelled"
}

const reply = ({ provider, name, version, run, status }: Held) => ({ provider, name, version, run, status })

/**
 * Serves `Providers` from `providers`. A handler's requirements come from the layer's context, so a handler may read
 * the preview's `Store`. Each call answers at once: an operation's run is `succeeded` or `failed` in the first answer,
 * the owner may see every record unless its `access` says otherwise, and search matches titles and snippets without
 * regard to case. An events cursor this layer never gave fails with `ServiceError` `Invalid`.
 *
 * Given `links`, a call needs a link to its provider operation: with none, or one `paused` or `revoked`, it fails with
 * `ServiceError` `Denied`. A link in `ask`, or an operation marked `approval: "always"`, holds the call: its run stays
 * `waiting_approval`, the handler never runs, the same key joins the held run, and `cancel` cancels it.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = <R = never>(
  providers: ReadonlyArray<Provider<R>>,
  options: Options = {}
): Layer.Layer<Providers, never, R> =>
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

      const held = yield* Ref.make<ReadonlyArray<Held>>([])
      const heldOf = (run: { readonly run: RunId }) =>
        Effect.map(Ref.get(held), (current) => current.find((item) => item.run === run.run))

      const apps: Shape["apps"] = {
        call: Effect.fnUntraced(function*(provider, name, version, input, call) {
          const operation = registered.get(provider)?.fake.contract.operations[name]?.[`v${version}`]
          const link = options.links?.find((item) => item.provider === provider && item.operation === name)
          if (options.links && (!link || link.mode === "paused" || link.mode === "revoked")) {
            return yield* new ServiceError({ reason: "Denied" })
          }
          if (!operation || (link?.mode !== "ask" && operation.approval !== "always")) {
            return yield* Effect.provideContext(simulated.call(provider, name, version, input, call), context)
          }

          const run = yield* Ref.modify(held, (current): [Held, ReadonlyArray<Held>] => {
            const earlier = current.find((item) =>
              item.provider === provider && item.name === name && item.version === version && item.key === call.key
            )
            if (earlier) return [earlier, current]

            const next: Held = {
              provider,
              name,
              version,
              key: call.key,
              run: heldRun(current.length + 1),
              status: "waiting_approval"
            }

            return [next, [...current, next]]
          })

          return reply(run)
        }),
        inspect: Effect.fnUntraced(function*(run, output) {
          const found = yield* heldOf(run)
          if (found) return reply(found)

          return yield* Effect.provideContext(simulated.inspect(run, output), context)
        }),
        cancel: Effect.fnUntraced(function*(run) {
          const found = yield* heldOf(run)
          if (!found) return yield* Effect.provideContext(simulated.cancel(run), context)

          const cancelled = { ...found, status: "cancelled" as const }
          yield* Ref.update(held, (current) => current.map((item) => item.run === found.run ? cancelled : item))

          return reply(cancelled)
        })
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
        if (start === undefined) return yield* new ServiceError({ reason: "Invalid", detail: "Unreadable cursor" })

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
