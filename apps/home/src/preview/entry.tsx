/**
 * The preview's pages: the desktop at `/`, the account flow at `/auth` and the intent page at `/intent/<id>`. Each builds the tab's preview once,
 * hands its seams to a fresh Home registry and renders the real screens beside the panel. `root.tsx` renders them.
 * @stability unstable
 * @since 0.0.1
 */
import { previewOrigin } from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import * as Live from "@envoyos/preview/Live"
import { Panel } from "@envoyos/preview/Panel"
import * as Store from "@envoyos/preview/Store"
import * as Transport from "@envoyos/preview/Transport"
import { Preferences } from "@envoyos/react-host/Preferences"
import { setupAppsAtom, setupAtom } from "@envoyos/react-host/setup/SetupAtoms"
import { createRuntime, useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { bindTheme } from "@envoyos/ui/theme"
import { Cause, Effect, Layer, Option, Predicate, Scope, Stream } from "effect"
import { HttpApiClient } from "effect/http-api"
import { KeyValueStore } from "effect/persistence"
import { AsyncResult, Atom } from "effect/reactivity"
import { use, useEffect, useState } from "react"

import { homeAtom } from "../atoms/home.ts"
import { ClockFormat } from "../components/ClockFormat.tsx"
import type { AccountHost } from "../features/account/hooks/useCeremony.ts"
import type { OwnerProfile } from "../features/account/model/accountMode.ts"
import { AccountScreen } from "../features/account/screens/AccountScreen.tsx"
import { ActivityScreen } from "../features/activity/screens/ActivityScreen.tsx"
import { SessionEnded } from "../features/home/components/SessionEnded.tsx"
import { GuestHome } from "../features/home/screens/GuestHome.tsx"
import { Home } from "../features/home/screens/HomeScreen.tsx"
import { IntentScreen } from "../features/intents/screens/IntentScreen.tsx"
import { enterSetup } from "../features/setup/model/enterSetup.ts"
import { SetupPage } from "../features/setup/screens/SetupPage.tsx"
import { SetupWizard } from "../features/setup/screens/SetupWizard.tsx"
import { markSignedIn, wasSignedIn } from "../lib/sessionMarker.ts"
import { HomeApi } from "./api.ts"
import { install, preview } from "./install.ts"
import { sections } from "./panel/sections.tsx"
import { previewApp, type Scenario } from "./scenarios.ts"
import type { Entry } from "./world/account.ts"
import type { World } from "./world/World.ts"

const bootstrapOf = (fetch: typeof globalThis.fetch) =>
  Atom.make(
    Effect.gen(function*() {
      const client = yield* HttpApiClient.make(HomeApi, { baseUrl: previewOrigin })

      return yield* client.dashboardBootstrap.bootstrap({ params: { surface: "home" } })
    }).pipe(Effect.provide(Endpoint.layerFetch(fetch)))
  )

const start = (scenario: Scenario, app: "home" | "auth") => {
  const runtime = createRuntime({ app, principal: "preview", grantRevision: "preview" })

  // oxlint-disable-next-line no-restricted-properties -- The preview page is an entry point; React awaits it.
  return Effect.runPromise(Effect.gen(function*() {
    // The tab's preview lives as long as the page, so its scope is never closed.
    const scope = yield* Scope.make()
    const context = yield* Layer.buildWithScope(
      preview(scenario, { origin: location.origin }).pipe(
        Layer.provideMerge(KeyValueStore.layerStorage(() => sessionStorage))
      ),
      scope
    )
    const panel = yield* Effect.provideContext(install(runtime.registry), context)
    const store = yield* Effect.provideContext(Store.Store, context)
    const { fetch } = yield* Effect.provideContext(Transport.Transport, context)
    const bootstrap = bootstrapOf(fetch)

    // Home has no live client of its own, so the preview refreshes its reads on every announced change.
    yield* Live.subscribe(store, { baseUrl: previewOrigin, app: previewApp }).pipe(
      Stream.runForEach((message) =>
        Effect.sync(() => {
          runtime.registry.refresh(homeAtom)
          runtime.registry.refresh(bootstrap)
          // A step of the save or of an install comes from the setup's own reads, which would then never stop.
          if ("resource" in message && message.resource === "report") return

          runtime.registry.refresh(setupAtom)
          runtime.registry.refresh(setupAppsAtom)
        })
      ),
      Effect.forkIn(scope)
    )

    return { runtime, panel, bootstrap, state: Atom.subscriptionRef(store.state) }
  }))
}

type Tab = Awaited<ReturnType<typeof start>>

// One preview per page: React may render a root twice, and both renders must share it.
const tabs = new Map<string, Promise<Tab>>()

const tabOf = (scenario: Scenario, app: "home" | "auth") => {
  const key = app + ":" + scenario
  const existing = tabs.get(key)
  if (existing) return existing

  const started = start(scenario, app)
  tabs.set(key, started)

  return started
}

function Unreachable({ retry }: { readonly retry: () => void }) {
  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-4 p-6 text-center">
      <h1 role="alert" className="text-lg font-semibold tracking-tight">Couldn’t reach the workspace.</h1>
      <button type="button" className="text-accent underline" onClick={retry}>Retry</button>
    </main>
  )
}

// The preview has no router of its own to send the owner to the setup.
function OpenSetup() {
  useEffect(() => location.replace("/setup"), [])

  return null
}

function Desktop({ bootstrap }: { readonly bootstrap: Tab["bootstrap"] }) {
  const result = useAtomValue(bootstrap)
  const refresh = useAtomRefresh(bootstrap)
  const error = result._tag === "Failure" ? Option.getOrUndefined(Cause.findErrorOption(result.cause)) : undefined
  const signedOut = Predicate.isTagged(error, "Unauthorized")
  const session = Option.getOrUndefined(AsyncResult.value(result))
  const [ended, dismiss] = useState(wasSignedIn)

  useEffect(() => {
    if (session) markSignedIn()
  }, [session])

  // A tab that was never signed in goes to sign-in, which also covers a fresh workspace's setup. The preview cannot
  // read whether the workspace has an owner, so it never shows the browser-local desktop that live Home shows then.
  useEffect(() => {
    if (signedOut && !ended) location.replace("/auth")
  }, [signedOut, ended])

  if (result._tag === "Initial" || signedOut && !ended) return null

  // When this tab's session ended, Home says so over the desktop, as it does live. The desktop's reads are refused.
  if (signedOut) {
    return (
      <>
        <Home preview />
        {ended && <SessionEnded onDismiss={() => dismiss(false)} />}
      </>
    )
  }

  if (!session) return <Unreachable retry={refresh} />
  if (session.setup) return <OpenSetup />

  return session.actor.kind === "guest"
    ? <GuestHome launch={{ session, refresh, refreshing: result.waiting, offline: result._tag === "Failure" }} />
    : <Home preview />
}

/**
 * The desktop of `scenario`, signed in as the panel's session, beside the panel.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DesktopPreview({ scenario }: { readonly scenario: Scenario }) {
  const tab = use(tabOf(scenario, "home"))

  return (
    <>
      <tab.runtime.Boundary>
        <Preferences surface="home" preview theme={bindTheme}>
          <ClockFormat>
            <Desktop bootstrap={tab.bootstrap} />
          </ClockFormat>
        </Preferences>
      </tab.runtime.Boundary>
      <Panel preview={tab.panel} sections={sections} />
    </>
  )
}

// A finished ceremony leaves for Home live. In preview it opens the desktop, which keeps the scenario for the tab.
const host: AccountHost = {
  leave: () => location.assign("/"),
  renew: () => {},
  openSetup: () => Promise.resolve(enterSetup())
}

const profileOf = ({ account }: World): OwnerProfile => ({
  name: account.workspace,
  image: null,
  setup: account.setup,
  ...(account.setup === "browser" || account.setup === "protected" || account.setup === "recovery") &&
    { remaining: 30 * 60_000 }
})

// The address `/auth` would carry live for the panel's flow.
const addressOf = (entry: Entry) => ({
  search: entry.page ? "?" + entry.page : "",
  hash: entry.link ? "#invite=" + entry.link : entry.claim ? "#claim=" + entry.claim : ""
})

function Account({ state }: { readonly state: Atom.Atom<Store.State<unknown>> }) {
  const world = useAtomValue(state).world as World
  const [view, setView] = useState(() => ({ opened: world.account.opened, profile: profileOf(world) }))

  // The profile loads once per visit, as `/public/owner.json` does live. A new flow from the panel is a new visit.
  if (view.opened !== world.account.opened) setView({ opened: world.account.opened, profile: profileOf(world) })

  return <AccountScreen key={view.opened} profile={view.profile} host={host} opened={addressOf(world.account.entry)} />
}

/**
 * The account flow of `scenario`, on the screen the panel's Account section picks, beside the panel.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountPreview({ scenario }: { readonly scenario: Scenario }) {
  const tab = use(tabOf(scenario, "auth"))

  return (
    <>
      <tab.runtime.Boundary>
        <Account state={tab.state} />
      </tab.runtime.Boundary>
      <Panel preview={tab.panel} sections={sections} />
    </>
  )
}

/**
 * The intent page for intent `id` of `scenario`, as the owner, beside the panel. It shares the desktop's tab, so a
 * sent item shows in the desktop's activity.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IntentPreview({ scenario, id }: { readonly scenario: Scenario; readonly id: string }) {
  const tab = use(tabOf(scenario, "home"))

  return (
    <>
      <tab.runtime.Boundary>
        <Preferences surface="home" preview theme={bindTheme}>
          <ClockFormat>
            <IntentScreen id={id} />
          </ClockFormat>
        </Preferences>
      </tab.runtime.Boundary>
      <Panel preview={tab.panel} sections={sections} />
    </>
  )
}

/**
 * The activity timeline of `scenario`, as the owner, beside the panel. It shares the desktop's tab, so a run from the
 * palette and the events the world holds show here.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivityPreview({ scenario }: { readonly scenario: Scenario }) {
  const tab = use(tabOf(scenario, "home"))

  return (
    <>
      <tab.runtime.Boundary>
        <Preferences surface="home" preview theme={bindTheme}>
          <ClockFormat>
            <ActivityScreen desktop="/" />
          </ClockFormat>
        </Preferences>
      </tab.runtime.Boundary>
      <Panel preview={tab.panel} sections={sections} />
    </>
  )
}

/**
 * The setup after the owner's account, beside the panel that jumps between its situations.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupPreview({ scenario }: { readonly scenario: Scenario }) {
  const tab = use(tabOf(scenario, "home"))

  return (
    <>
      <tab.runtime.Boundary>
        <Preferences surface="home" preview theme={bindTheme}>
          <ClockFormat>
            <SetupPage preview>
              <SetupWizard onDone={() => host.leave("/")} />
            </SetupPage>
          </ClockFormat>
        </Preferences>
      </tab.runtime.Boundary>
      <Panel preview={tab.panel} sections={sections} />
    </>
  )
}
