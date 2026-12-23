/**
 * The three checks every preview runs in its app's tests: each fixture encodes through its endpoint's success schema,
 * each page of each scenario loads without a defect or an `Unsimulated` hit, and each action replays from the saved
 * log to the same world.
 * @stability unstable
 * @since 0.0.1
 */
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as HttpApi from "effect/http-api/HttpApi"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Layer from "effect/Layer"
import * as KeyValueStore from "effect/persistence/KeyValueStore"
import * as Schema from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"
import * as SubscriptionRef from "effect/SubscriptionRef"

import type * as Pages from "./Pages.tsx"
import * as Store from "./Store.ts"
import * as Transport from "./Transport.ts"

/**
 * A failed check, with one line per thing that failed.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CheckError extends Schema.TaggedError<CheckError>("@envoyos/preview/Testing/CheckError")("CheckError", {
  check: Schema.Literals(["fixtures", "routes", "replay"]),
  failures: Schema.Array(Schema.String)
}) {
  override get message() {
    return "Preview " + this.check + " check failed:\n" + this.failures.map((line) => "- " + line).join("\n")
  }
}

const fail = (check: CheckError["check"], failures: ReadonlyArray<string>) =>
  failures.length === 0 ? Effect.void : Effect.fail(new CheckError({ check, failures }))

/**
 * What a world serves, per group and endpoint of an API: each entry builds the endpoint's decoded success value from
 * the world. A server group can answer with the same functions, so the check covers what the server sends.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Fixtures<Groups extends HttpApiGroup.Constraint, World> = {
  readonly [Group in Groups as HttpApiGroup.Identifier<Group>]?: {
    readonly [Endpoint in HttpApiGroup.Endpoints<Group> as HttpApiEndpoint.Identifier<Endpoint>]?: (
      world: World
    ) => HttpApiEndpoint.SuccessWithIdentifier<Endpoint, HttpApiEndpoint.Identifier<Endpoint>>
  }
}

type Encode = (input: unknown) => Effect.Effect<unknown, Schema.SchemaError>

const successSchemas = <Id extends string, Groups extends HttpApiGroup.Constraint>(
  api: HttpApi.HttpApi<Id, Groups>
) => {
  const found = new Map<string, ReadonlyArray<Encode>>()

  HttpApi.reflect(api, {
    onGroup: () => {},
    onEndpoint: ({ endpoint, group, successes }) => {
      const schemas = [...successes.values()].flat()
      // Success schemas declare no services in a preview API; the cast drops the `unknown` that `Schema.Top` carries.
      found.set(
        group.identifier + "." + endpoint.identifier,
        schemas.map((schema) => Schema.encodeUnknownEffect(schema) as Encode)
      )
    }
  })

  return found
}

const describe = (issue: SchemaIssue.Issue | unknown) => String(issue)

/**
 * Check D5 test 1: build every fixture from `world` and encode it through its endpoint's success schema. Fails with
 * every fixture that does not encode, and every fixture whose endpoint the API no longer declares.
 * @stability unstable
 * @category checks
 * @since 0.0.1
 */
export const checkFixtures = Effect.fnUntraced(
  function*<Id extends string, Groups extends HttpApiGroup.Constraint, World>(
    api: HttpApi.HttpApi<Id, Groups>,
    fixtures: Fixtures<Groups, World>,
    world: World
  ) {
    const schemas = successSchemas(api)
    const failures: Array<string> = []
    const groups = fixtures as Record<string, Record<string, ((world: World) => unknown) | undefined> | undefined>

    for (const [group, endpoints] of Object.entries(groups)) {
      for (const [endpoint, build] of Object.entries(endpoints ?? {})) {
        if (!build) continue
        const key = group + "." + endpoint
        const encoders = schemas.get(key)

        if (!encoders) {
          failures.push(key + ": the API declares no such endpoint")
          continue
        }

        const value = build(world)
        const exits = yield* Effect.forEach(encoders, (encode) => Effect.exit(encode(value)))

        if (exits.some(Exit.isSuccess)) continue
        failures.push(
          key + ": " + exits.map((exit) => describe(Exit.isFailure(exit) ? Cause.squash(exit.cause) : exit)).join("; ")
        )
      }
    }

    return yield* fail("fixtures", failures)
  }
)

// Each load builds its preview once, the way a page load does, so the checks build layers rather than provide them per
// call.
const over = <A, E>(
  layer: Layer.Layer<A, E, KeyValueStore.KeyValueStore>,
  storage: Layer.Layer<KeyValueStore.KeyValueStore>
) => layer.pipe(Layer.provide(storage))

const within = <A, E, ROut, E2>(effect: Effect.Effect<A, E, ROut>, layer: Layer.Layer<ROut, E2>) =>
  Effect.scoped(Effect.flatMap(Layer.build(layer), (context) => Effect.provideContext(effect, context)))

/**
 * Check D5 test 2: open each page of each scenario and fail when a page's `visit` fails or the server answers any of
 * its requests with a defect, an `Unsimulated` endpoint among them. Each scenario starts from a fresh, empty storage.
 * A page with a `session` opens as that session, and a page without one as the scenario's starting session.
 *
 * `visit` is the app's: it renders the route against the preview transport, or fetches what the route loads, and
 * waits until the route has settled.
 * @stability unstable
 * @category checks
 * @since 0.0.1
 */
export const checkRoutes = Effect.fnUntraced(function*<Scenario extends string, World, A, E>(options: {
  readonly scenarios: ReadonlyArray<Scenario>
  readonly layer: (
    scenario: Scenario
  ) => Layer.Layer<A | Transport.Transport | Store.Store, E, KeyValueStore.KeyValueStore>
  readonly pages: Pages.PageList<World>
  readonly visit: (
    page: Pages.Page,
    scenario: Scenario
  ) => Effect.Effect<unknown, unknown, A | Transport.Transport | Store.Store>
}) {
  const failures: Array<string> = []

  for (const scenario of options.scenarios) {
    const found = yield* Effect.gen(function*() {
      const transport = yield* Transport.Transport
      const world = yield* Store.read<World>()
      const starting = (yield* Store.settings).session
      const lines: Array<string> = []

      for (const page of options.pages(world).flatMap((group) => group.pages)) {
        const where = scenario + " " + page.path
        // A page without a session opens as the scenario starts, whatever session an earlier page chose.
        const session = page.session ?? starting

        yield* Store.configure((current) => current.session === session ? current : { ...current, session })

        const seen = (yield* transport.defects).length
        const exit = yield* Effect.exit(options.visit(page, scenario))
        const defects = (yield* transport.defects).slice(seen)

        if (Exit.isFailure(exit)) lines.push(where + ": " + describe(Cause.squash(exit.cause)))
        for (const { defect, method, path } of defects) {
          const reason = defect instanceof Transport.Unsimulated
            ? "unsimulated " + defect.group + "." + defect.endpoint
            : describe(defect)
          lines.push(where + ": " + method + " " + path + " died, " + reason)
        }
      }

      return lines
    }).pipe(
      (body) => within(body, over(options.layer(scenario), KeyValueStore.layerMemory)),
      Effect.catchCause((cause) =>
        Effect.succeed([scenario + ": the preview did not start, " + describe(Cause.squash(cause))])
      )
    )

    failures.push(...found)
  }

  return yield* fail("routes", failures)
})

/**
 * Check D5 test 3: dispatch `entries` in order, then load the store again over the same storage and compare. Fails
 * when an action has no entry, an entry is refused, or the replayed world or revision differs (by `Equal.equals`).
 * @stability unstable
 * @category checks
 * @since 0.0.1
 */
export const checkReplay = Effect.fnUntraced(function*<World, E>(options: {
  readonly layer: Layer.Layer<Store.Store, E, KeyValueStore.KeyValueStore>
  readonly actions: ReadonlyArray<Store.AnyAction<World>>
  readonly entries: ReadonlyArray<Store.Entry>
}) {
  const failures: Array<string> = []
  const covered = new Set(options.entries.map((entry) => entry.name))

  for (const action of options.actions) {
    if (!covered.has(action.name)) failures.push(action.name + ": no entry exercises it")
  }

  // One storage for both loads, as one tab keeps its session storage across a reload.
  const storage = Layer.succeedContext(yield* Layer.build(KeyValueStore.layerMemory))
  const load = <A, R>(effect: Effect.Effect<A, R, Store.Store>) => within(effect, over(options.layer, storage))
  const current = Effect.flatMap(Store.Store, (store) => SubscriptionRef.get(store.state))

  const before = yield* load(Effect.gen(function*() {
    const store = yield* Store.Store

    for (const [index, entry] of options.entries.entries()) {
      const exit = yield* Effect.exit(store.dispatch(entry))
      if (Exit.isFailure(exit)) {
        failures.push("entry " + index + " " + entry.name + ": refused, " + describe(Cause.squash(exit.cause)))
      }
    }

    return yield* current
  }))
  const after = yield* load(current)

  if (after.revision !== before.revision) {
    failures.push("replay reached revision " + after.revision + ", not " + before.revision)
  }
  if (!Equal.equals(after.world, before.world)) failures.push("the replayed world differs from the one it replays")

  return yield* fail("replay", failures)
}, Effect.scoped)
