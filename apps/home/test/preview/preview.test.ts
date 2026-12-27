/**
 * Tests the Home preview world: fixtures, pages, actions and sign-in.
 */
import { assert, it, vi } from "@effect/vitest"
import { apiConnectionAtom, previewOrigin } from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import type { Page } from "@envoyos/preview/Pages"
import * as Store from "@envoyos/preview/Store"
import * as Testing from "@envoyos/preview/Testing"
import * as Transport from "@envoyos/preview/Transport"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Effect, Layer, Option, Redacted } from "effect"
import { HttpApiClient } from "effect/http-api"
import { KeyValueStore } from "effect/persistence"
import { AtomRegistry } from "effect/reactivity"

import { homeAtom } from "../../src/atoms/home.ts"
import { logoutAtom, passkeyAtom, passwordAtom } from "../../src/features/account/atoms/identity.ts"
import { pushDeviceAtom } from "../../src/features/notifications/atoms/device.ts"
import { devicePushAtom, disablePushAtom, enablePushAtom } from "../../src/features/notifications/atoms/push.ts"
import { design } from "../../src/features/widgets/atoms/design.ts"
import * as Account from "../../src/preview/actions/account.ts"
import { notify, readAll, requestApproval, runOperation, settleApproval } from "../../src/preview/actions/activity.ts"
import { recordGoal, setAppState } from "../../src/preview/actions/desktop.ts"
import { captureText, sendIntent } from "../../src/preview/actions/intents.ts"
import { disableChannel, registerPush } from "../../src/preview/actions/notifications.ts"
import { setup as Setup } from "../../src/preview/actions/setup.ts"
import { HomeApi } from "../../src/preview/api.ts"
import { castOf, guestId, ownerId } from "../../src/preview/cast.ts"
import { fixtures } from "../../src/preview/fixtures.ts"
import { actions, install, preview, store } from "../../src/preview/install.ts"
import { pages } from "../../src/preview/panel/pages.ts"
import { type Scenario, scenarios } from "../../src/preview/scenarios.ts"
import { pairing, recoveryCodes } from "../../src/preview/world/account.ts"
import { homeId } from "../../src/preview/world/ids.ts"
import { sharedText } from "../../src/preview/world/intents.ts"
import { channelId } from "../../src/preview/world/notifications.ts"
import { makeWorld, type World } from "../../src/preview/world/World.ts"

const now = Date.UTC(2026, 11, 22, 9)
const origin = "http://localhost:5173"
const scenarioIds = Object.keys(scenarios) as ReadonlyArray<Scenario>
const journal = makeWorld(castOf("household"), now).desktop.apps.find((app) => app.id === "journal")!.installation

it.effect("every fixture encodes through its endpoint in every scenario", () =>
  Effect.forEach(scenarioIds, (scenario) => Testing.checkFixtures(HomeApi, fixtures, makeWorld(castOf(scenario), now))))

it("serves a Home summary in the shapes and limits the server sends", () => {
  const summary = fixtures.dashboard.home(makeWorld(castOf("heavy"), now))
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

  assert.isAtMost(summary.inbox.length, 12)
  assert.isAtMost(summary.runs.length, 12)
  assert.isAtMost(summary.approvals.length, 12)
  assert.isAtMost(summary.machines.length, 24)
  for (const row of [...summary.inbox, ...summary.runs, ...summary.approvals, ...summary.machines]) {
    assert.match(row.id, uuid)
  }
  for (const run of summary.runs) assert.include(["queued", "running", "completed", "failed"], run.status)
  for (const app of summary.apps) {
    assert.isString(app.origin)
    const live = app.desktop?.widgets?.some((widget) => widget.kind === "live" && widget.provider)
    assert.strictEqual(app.installation !== undefined, !!live, app.id)
  }
})

// Each visit loads what the route loads: the desktop reads its startup state, then the owner's summary through the
// real Home atom. The account page reads nothing until a ceremony runs.
const visit = Effect.fnUntraced(function*(page: Page) {
  if (page.path !== "/") return

  const { fetch } = yield* Transport.Transport
  const registry = AtomRegistry.make()
  registry.set(apiConnectionAtom, { _tag: "Preview", fetch })

  const session = yield* HttpApiClient.make(HomeApi, { baseUrl: previewOrigin }).pipe(
    Effect.flatMap((client) => client.dashboardBootstrap.bootstrap({ params: { surface: "home" } })),
    Effect.provide(Endpoint.layerFetch(fetch))
  )
  if (session.actor.kind === "owner") yield* AtomRegistry.getResult(registry, homeAtom)
})

it.effect("opens every page of every scenario", () =>
  Testing.checkRoutes({
    scenarios: scenarioIds,
    layer: (scenario) => preview(scenario, { origin, now, delay: 0 }),
    pages,
    visit
  }))

it.effect("replays every action to the same world", () =>
  Testing.checkReplay({
    layer: store("household", { now }),
    actions,
    entries: [
      Account.enter("pairing"),
      setAppState("journal", "failed"),
      recordGoal(journal, "Travel", true),
      sendIntent(sharedText, "tide", "task"),
      captureText("00000000-0000-4000-8000-000000000403", "tide", "inbox", "Call the plumber"),
      notify("journal", "Backup finished"),
      runOperation("journal", "sync"),
      readAll(),
      requestApproval("journal"),
      settleApproval(homeId("approval", 1)),
      Account.changeSignIn("alex", "a-new-password"),
      Account.recoverWithPassword(recoveryCodes(1)[0]!, "alex", "another-password"),
      Account.recoverWithPasskey(recoveryCodes(2)[0]!, "passkey-a", "public-key-a"),
      Account.addPasskey("passkey-b", "public-key-b"),
      Account.replaceCodes(),
      Account.join("invite-1", "passkey-c", "public-key-c"),
      Account.approveGuest(guestId(3)),
      Account.claim("invite-2", guestId(1)),
      Account.signInGuest(guestId(1)),
      Account.approvePairing(pairing(1, now).code),
      Account.requestPairing(),
      Account.invite(),
      Account.enter("setupBrowser"),
      Account.setUp("sam", "a-setup-password", "Home", null),
      Account.enter("restore"),
      Account.restore("alex", "a-restored-password"),
      registerPush(origin, "device-1", "Home on macOS"),
      registerPush(origin, "device-1", "Home on macOS"),
      disableChannel(channelId(2)),
      Setup.showSituation("fresh"),
      Setup.openSetup(true),
      Setup.stageStep("files", "photos", false),
      Setup.stageStep("backups", "archive", true),
      Setup.stageStep("telegram", "@preview_home_bot", false),
      Setup.startApply("00000000-0000-4000-8000-000000000501", null),
      Setup.advanceApply(),
      Setup.advanceApply(),
      Setup.advanceApply(),
      Setup.skipStep("backups", true),
      Setup.setUpModels("claude-opus-5-5, claude-haiku-5-5"),
      Setup.openTelegramLink(),
      Setup.awaitTelegram(),
      Setup.awaitTelegram(),
      Setup.startInstall("00000000-0000-4000-8000-000000000502", "tide"),
      Setup.advanceInstall(),
      Setup.advanceInstall(),
      Setup.advanceInstall(),
      Setup.refuseInstall(true),
      Setup.dismissSetup(true)
    ]
  }))

it.effect("records a live widget action and serves the new values", () =>
  Effect.gen(function*() {
    const { fetch } = yield* Transport.Transport
    const client = yield* HttpApiClient.make(HomeApi, { baseUrl: previewOrigin }).pipe(
      Effect.provide(Endpoint.layerFetch(fetch))
    )
    const read = (action?: { readonly id: string; readonly value: boolean }) =>
      client.dashboard.widget({
        payload: {
          installation: journal as InstallationId,
          revision: 1,
          key: "00000000-0000-4000-8000-000000000999",
          input: { widget: "goal", settings: { notebook: "Travel" }, ...action && { action } }
        }
      }).pipe(Effect.provide(Endpoint.layerFetch(fetch)))

    assert.strictEqual((yield* read())?.values.pace, "180 of 500 words")

    yield* read({ id: "complete", value: true })

    assert.deepStrictEqual((yield* read())?.values.done, true)
    assert.strictEqual((yield* Store.read<World>()).desktop.goals.Travel, true)
  }).pipe(
    Effect.provide(preview("household", { origin, now, delay: 0 }).pipe(Layer.provideMerge(KeyValueStore.layerMemory)))
  ))

it.effect("keeps the setup through a restart, fails one provider and installs the first app", () =>
  Effect.gen(function*() {
    const { fetch } = yield* Transport.Transport
    const { dashboardBootstrap, setup } = yield* HttpApiClient.make(HomeApi, { baseUrl: previewOrigin }).pipe(
      Effect.provide(Endpoint.layerFetch(fetch))
    )
    const launch = dashboardBootstrap.bootstrap({ params: { surface: "home" } })
    yield* Store.act(Setup.showSituation, "fresh")

    yield* Effect.gen(function*() {
      assert.isTrue((yield* launch).setup)
      yield* setup.cloudflare({ payload: { token: Redacted.make("token"), buckets: { backups: "fail-later" } } })
      yield* setup.apply({ payload: { operation: "00000000-0000-4000-8000-000000000501" } })
      assert.strictEqual((yield* setup.state()).apply?.phase, "running")
      assert.strictEqual((yield* Effect.flip(setup.state()))._tag, "Unavailable")

      const { apply, steps } = yield* setup.state()
      assert.deepStrictEqual(apply?.results.map(({ provider, status }) => [provider, status]), [
        ["r2", "applied"],
        ["backup", "failed"]
      ])
      assert.deepStrictEqual(steps.slice(0, 2).map((item) => item.status), ["done", "staged"])

      const offer = (yield* setup.apps()).find((app) => app.slug === "tide")
      yield* setup.install({ payload: { slug: "tide", digest: offer?.digest ?? "" } })
      const phases = yield* Effect.replicateEffect(setup.apps(), 3)
      assert.deepStrictEqual(
        phases.map((apps) => apps.find((app) => app.slug === "tide")?.install?.phase),
        ["running", "running", "complete"]
      )
      assert.strictEqual((yield* setup.open({ payload: { open: false } })).open, false)
      assert.isUndefined((yield* launch).setup)
    }).pipe(Effect.provide(Endpoint.layerFetch(fetch)))
  }).pipe(
    Effect.provide(preview("owner", { origin, now, delay: 0 }).pipe(Layer.provideMerge(KeyValueStore.layerMemory)))
  ))

it.effect("designs a widget through the real builder atom", () =>
  Effect.gen(function*() {
    const { fetch } = yield* Transport.Transport
    const registry = AtomRegistry.make()
    registry.set(apiConnectionAtom, { _tag: "Preview", fetch })

    registry.set(design, { payload: { key: "00000000-0000-4000-8000-000000000998", question: "Water the garden" } })
    const result = yield* AtomRegistry.getResult(registry, design, { suspendOnWaiting: true })

    assert.strictEqual(result.title, "Water the garden")
    assert.isAbove(result.blocks.length, 0)
  }).pipe(
    Effect.provide(preview("household", { origin, now, delay: 0 }).pipe(Layer.provideMerge(KeyValueStore.layerMemory)))
  ))

it.effect("resolves reference chips in every state Core answers", () =>
  Effect.gen(function*() {
    const { fetch } = yield* Transport.Transport
    const client = yield* HttpApiClient.make(HomeApi, { baseUrl: previewOrigin }).pipe(
      Effect.provide(Endpoint.layerFetch(fetch))
    )
    const resolve = (ids: ReadonlyArray<[string, string]>) =>
      client.references.resolve({ payload: { references: ids.map(([app, id]) => ({ app, kind: "entry", id })) } }).pipe(
        Effect.map(({ items }) => items.map((item) => [item.state, item.access, item.stale ?? false])),
        Effect.provide(Endpoint.layerFetch(fetch))
      )

    assert.deepStrictEqual(
      yield* resolve([["journal", "lisbon"], ["journal", "winter"], ["journal", "gone"], ["nowhere", "x"]]),
      [
        ["ok", "write", false],
        ["ok", "read", true],
        ["missing", "none", false],
        ["unavailable", "none", false]
      ]
    )

    yield* Store.act(setAppState, "journal", "failed")
    assert.deepStrictEqual(yield* resolve([["journal", "lisbon"]]), [["unavailable", "none", false]])
  }).pipe(
    Effect.provide(preview("household", { origin, now, delay: 0 }).pipe(Layer.provideMerge(KeyValueStore.layerMemory)))
  ))

it.effect("answers each capture with the run it started, and a retry with the same run", () =>
  Effect.gen(function*() {
    const { fetch } = yield* Transport.Transport
    const client = yield* HttpApiClient.make(HomeApi, { baseUrl: previewOrigin }).pipe(
      Effect.provide(Endpoint.layerFetch(fetch))
    )
    const tide = (yield* Store.read<World>()).desktop.apps.find((app) => app.id === "tide")!.installation
    const capture = (key: string, text: string) =>
      client.intents.capture({ payload: { installation: tide as InstallationId, handler: "inbox", key, text } }).pipe(
        Effect.map((answer) => answer._tag === "Sent" ? answer.run : ""),
        Effect.provide(Endpoint.layerFetch(fetch))
      )

    const first = yield* capture("00000000-0000-4000-8000-000000000a01", "Call the plumber")
    const retry = yield* capture("00000000-0000-4000-8000-000000000a01", "Call the plumber")
    const second = yield* capture("00000000-0000-4000-8000-000000000a02", "Buy milk")

    assert.strictEqual(retry, first)
    assert.notStrictEqual(second, first)
    assert.deepStrictEqual((yield* Store.read<World>()).activity.runs.slice(0, 2).map((run) => run.id), [second, first])
  }).pipe(
    Effect.provide(preview("household", { origin, now, delay: 0 }).pipe(Layer.provideMerge(KeyValueStore.layerMemory)))
  ))

it.effect("signs in through the real account atoms with the scenario's passkey and password", () =>
  Effect.gen(function*() {
    const registry = AtomRegistry.make()
    yield* install(registry)
    yield* Store.configure((current) => ({ ...current, session: "signedOut" }))

    // The identity atoms send to the page's own origin.
    vi.stubGlobal("location", { origin })
    registry.mount(passkeyAtom)
    registry.set(passkeyAtom, { mode: "login" })
    const passkey = yield* AtomRegistry.getResult(registry, passkeyAtom, { suspendOnWaiting: true })

    assert.deepStrictEqual(passkey, { id: ownerId, kind: "owner" })
    assert.strictEqual((yield* Store.settings).session, "owner")

    registry.mount(passwordAtom)
    registry.set(passwordAtom, { mode: "login", username: "alex", password: "wrong-password" })
    const refused = yield* Effect.flip(AtomRegistry.getResult(registry, passwordAtom, { suspendOnWaiting: true }))

    assert.strictEqual(refused._tag, "Unauthorized")
    vi.unstubAllGlobals()
  }).pipe(
    Effect.provide(preview("household", { origin, now, delay: 0 }).pipe(Layer.provideMerge(KeyValueStore.layerMemory)))
  ))

it.effect("turns push on for this device through the real atoms, and off", () =>
  Effect.gen(function*() {
    const registry = AtomRegistry.make()
    yield* install(registry)

    const saved = new Map<string, string>()
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value)
    })
    const write = (atom: typeof enablePushAtom) => {
      registry.mount(atom)
      registry.set(atom, undefined)

      return AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true })
    }
    const state = () => AtomRegistry.getResult(registry, devicePushAtom, { suspendOnWaiting: true })

    assert.deepStrictEqual(yield* state(), { _tag: "Off" })

    yield* write(enablePushAtom)
    const on = yield* state()

    assert.strictEqual(on._tag, "On")
    assert.containsSubset(on, {
      channel: { kind: "push", label: "Home on this browser", verified: now, disabled: null }
    })

    registry.mount(disablePushAtom)
    registry.set(disablePushAtom, { channel: on._tag === "On" ? on.channel.id : undefined })
    yield* AtomRegistry.getResult(registry, disablePushAtom, { suspendOnWaiting: true })

    assert.deepStrictEqual(yield* state(), { _tag: "Off" })
    assert.strictEqual((yield* Store.read<World>()).notifications.channels.at(-1)?.disabled, now)

    // Signing out ends this browser's subscription, so alerts stop reaching it.
    vi.stubGlobal("location", { origin })
    yield* write(enablePushAtom)
    registry.mount(logoutAtom)
    registry.set(logoutAtom, undefined)
    yield* AtomRegistry.getResult(registry, logoutAtom, { suspendOnWaiting: true })

    assert.isTrue(Option.isNone(yield* registry.get(pushDeviceAtom).current))
    vi.unstubAllGlobals()
  }).pipe(
    Effect.provide(preview("household", { origin, now, delay: 0 }).pipe(Layer.provideMerge(KeyValueStore.layerMemory)))
  ))
