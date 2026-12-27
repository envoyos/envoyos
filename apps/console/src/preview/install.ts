/**
 * Console's preview for one tab: the scenario's store, the simulated server served through the kit's transport, the
 * simulated live stream and the panel. The app gets a `Preview` connection and a live source; nothing else in it
 * changes.
 * @stability unstable
 * @since 0.0.1
 */
import { CeremonyCancelled, credentialsAtom, PasskeyRequired } from "@envoyos/client/Passkeys"
import * as Activation from "@envoyos/preview/Activation"
import * as Live from "@envoyos/preview/Live"
import * as Network from "@envoyos/preview/Network"
import * as PanelAtoms from "@envoyos/preview/PanelAtoms"
import * as Passkeys from "@envoyos/preview/Passkeys"
import * as Store from "@envoyos/preview/Store"
import * as Transport from "@envoyos/preview/Transport"
import { liveSourceAtom } from "@envoyos/react/Live"
import { Effect, Layer, Scope, SubscriptionRef } from "effect"
import { KeyValueStore } from "effect/persistence"

import { bind } from "../lib/atomRegistry.ts"
import { actions } from "./actions/Actions.ts"
import { ConsoleApi } from "./api.ts"
import { castOf } from "./cast.ts"
import { type Scenario, scenarios } from "./scenarios.ts"
import { installationsFixtures } from "./server/installations.ts"
import { intelligenceFixtures } from "./server/intelligence.ts"
import { notificationsFixtures } from "./server/notifications.ts"
import { server } from "./server/PreviewApi.ts"
import { sessions } from "./server/session.ts"
import { systemFixtures } from "./server/system.ts"
import { makeWorld, type World } from "./world/World.ts"

export { ConsolePanel } from "./panel/Panel.tsx"

/**
 * How the panel names each API area.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const areaLabels = {
  system: "Release and apps",
  systemConfirm: "Confirm it’s you",
  dashboard: "Home, storage and access",
  execution: "Runs and jobs",
  events: "Events and automations",
  schedules: "Schedules",
  machines: "Machines",
  notifications: "Inbox and delivery",
  agents: "Agents",
  installations: "Installations and host",
  integrations: "Connections and tools",
  intelligence: "AI providers and spend",
  mcp: "MCP",
  workspaceMaintenance: "Workspace settings and search",
  recovery: "Recovery",
  webhooks: "Webhooks",
  telemetry: "Telemetry",
  setup: "Setup"
} as const

/**
 * The store of `scenario`, without storage. `now` fixes the time, for tests.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const storeLayer = (scenario: Scenario, now?: number) =>
  Store.layer({
    app: "console",
    scenario,
    world: (at) => makeWorld(castOf(scenario), at),
    actions,
    session: "owner",
    liveApp: "system",
    now
  })

/**
 * The scenario's store and server, without storage: what the route test builds once per scenario.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const serverLayer = (scenario: Scenario, now?: number) =>
  Transport.layer(ConsoleApi, server).pipe(Layer.provideMerge(storeLayer(scenario, now)))

/**
 * A Console registry over the preview transport and live stream, signed in as the cast's owner. Like the live
 * Console's bootstrap, the world at launch answers the shell's first reads.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const operator = Effect.gen(function*() {
  const { fetch } = yield* Transport.Transport
  const world = yield* Store.read<World>()
  const bound = bind(
    world.cast.owner.id,
    "preview",
    { _tag: "Preview", fetch },
    {
      unread: notificationsFixtures.notifications.unread(world).count,
      providers: intelligenceFixtures.intelligence.connections(world),
      applications: systemFixtures.system.applications(world),
      installations: installationsFixtures.installations.list(world)
    }
  )

  bound.runtime.registry.set(liveSourceAtom, yield* Live.source)

  // Console only asks for a passkey to confirm the owner, so the panel's passkey mode is the whole answer.
  const store = yield* Store.Store
  const prompt = Effect.gen(function*() {
    const { passkeys } = yield* SubscriptionRef.get(store.settings)
    if (passkeys === "approve") return {}

    return yield* passkeys === "cancel" ? new CeremonyCancelled() : new PasskeyRequired()
  })
  bound.runtime.registry.set(credentialsAtom, { create: () => prompt, get: () => prompt })

  return bound
})

/**
 * Start the preview of `scenario` for this tab. The layer stays built for the tab's life, over session storage, so
 * panel actions and settings replay after a reload. Returns the Console registry and the panel's view of the store.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const start = Effect.fnUntraced(function*(scenario: Scenario) {
  const layer = Layer.mergeAll(
    Transport.layer(ConsoleApi, server),
    Passkeys.layer({ origin: location.origin }),
    Activation.layer({ app: "console", scenario, scenarios })
  ).pipe(
    Layer.provideMerge(storeLayer(scenario)),
    Layer.provideMerge(KeyValueStore.layerStorage(() => sessionStorage))
  )
  // Never closed: the preview lives as long as the tab.
  const context = yield* Layer.buildWithScope(layer, yield* Scope.make())

  return yield* Effect.gen(function*() {
    const console = yield* operator
    const preview = yield* PanelAtoms.connect({ areas: Network.areas(ConsoleApi, areaLabels), sessions })

    return { operator: console, preview }
  }).pipe(Effect.provideContext(context))
})
