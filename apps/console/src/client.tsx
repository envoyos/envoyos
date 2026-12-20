/**
 * Console owns its session, router and isolated preview.
 * @stability unstable
 * @since 0.0.1
 */
import "./styles.css"
import { Launch } from "@envoyos/react-host/Launch"
import { useOwner } from "@envoyos/react-host/Owner"
import { Preferences } from "@envoyos/react-host/Preferences"
import { PreviewPanel, previewState } from "@envoyos/react-host/Preview"
import { origins } from "@envoyos/react/Branding"
import { SkeletonProvider } from "@envoyos/ui/skeleton"
import { bindTheme, initializeTheme } from "@envoyos/ui/theme"
import { RouterProvider, useRouterState } from "@tanstack/react-router"
import { Effect } from "effect"
import { lazy, type ReactNode, Suspense, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"

import { rememberSetup, setupReturn } from "./features/connections/model/setupReturn.ts"
import { OpeningWorkspace } from "./features/shell/components/ScreenState.tsx"
import type { bind } from "./lib/atomRegistry.ts"
import { getRouter } from "./router.tsx"

initializeTheme("account")
const root = createRoot(document.getElementById("root")!)
const scenarios = {
  workspace: "Workspace",
  empty: "Empty",
  loading: "Loading",
  error: "Error",
  offline: "Offline",
  denied: "Access denied",
  partial: "Partial",
  stale: "Stale",
  refresh: "Refresh fails",
  large: "Large list"
}
const setupLink = /^\/applications\/[a-z0-9-]+$/.test(location.pathname) &&
  /^#setup=[a-f0-9-]{36}$/.test(location.hash)
const scenario = previewState("console", scenarios, true, setupLink)
const origin = origins("app").api
const controls = scenario && <PreviewPanel app="Console" scenarios={scenarios} state={scenario} />

const opening = location.pathname === "/mcp" && new URLSearchParams(location.search).has("authorize")
  ? (
    <main role="status" className="grid min-h-dvh place-items-center text-sm text-fg-muted">
      Loading access request…
    </main>
  )
  : <OpeningWorkspace />

function ConsoleEntry({ fallback }: { fallback?: ReactNode }) {
  const owner = useOwner(false, "console")
  const setup = owner && owner.setup !== "complete"

  useEffect(() => {
    if (setup) location.replace(origins("app").account + "?setup&destination=console")
  }, [setup])

  if (owner === undefined || setup) {
    return opening
  }
  return fallback ?? <Denied />
}

const SignIn = lazy(() => import("./SignIn.tsx").then((module) => ({ default: module.SignIn })))

function Denied() {
  return (
    <Suspense fallback={opening}>
      <SignIn preview={!!scenario} setupLink={setupLink} />
    </Suspense>
  )
}

function Console({ create }: { create: () => ReturnType<typeof bind> }) {
  const [operator] = useState(create)
  const [router] = useState(() => getRouter({ operator, scenario, origin }))
  const review = useRouterState({
    router,
    select: ({ location }) => location.pathname === "/mcp" && new URLSearchParams(location.searchStr).has("authorize")
  })
  const { Boundary, revoke } = operator.runtime
  useEffect(() => revoke, [revoke])

  return (
    <>
      <Boundary denied={<Denied />}>
        <Preferences theme={bindTheme} surface="console" preview={!!scenario}>
          <SkeletonProvider>
            <RouterProvider router={router} />
          </SkeletonProvider>
        </Preferences>
      </Boundary>
      {!review && controls}
    </>
  )
}

const start = Effect.gen(function*() {
  if (scenario === "denied" || (!scenario && location.hostname === "localhost")) {
    root.render(
      <>
        <Denied />
        {controls}
      </>
    )
    return
  }
  if (scenario) {
    root.render(opening)
    const { preview } = yield* Effect.tryPromise(() => import("./preview/install.ts"))
    const operator = preview(scenario)
    root.render(<Console create={() => operator} />)
    return
  }

  if (location.pathname === "/" && !location.search && !location.hash) {
    const path = setupReturn("login")
    if (path) {
      rememberSetup("login", "")
      history.replaceState(null, "", path)
    }
  }

  // A domain handoff starts and ends in this tab. Only the fixed Settings route can be resumed.
  try {
    const until = sessionStorage.getItem("envoyos.domain.confirm")
    if (until) {
      sessionStorage.removeItem("envoyos.domain.confirm")
      if (Number(until) > Date.now() && location.pathname === "/") {
        history.replaceState(null, "", "/settings?area=domains")
      }
    }
  } catch {
    // Browsers may block session storage.
  }

  root.render(opening)
  const { connect } = yield* Effect.tryPromise(() => import("./lib/atomRegistry.ts"))

  root.render(
    <Launch
      surface="console"
      opening={opening}
      signedOut={<ConsoleEntry />}
      unavailable={(fallback) => <ConsoleEntry fallback={fallback} />}
    >
      {(session) => <Console create={() => connect(origin, session)} />}
    </Launch>
  )
})

Effect.runFork(start.pipe(
  Effect.tapCause((cause) => Effect.logError("Console failed to start", cause)),
  Effect.catch(() => Effect.sync(() =>
    root.render(
      <main role="alert">
        Couldn’t load Console. <button onClick={() => location.reload()}>Retry</button>
      </main>
    )
  ))
))
