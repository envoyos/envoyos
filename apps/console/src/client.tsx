/**
 * Console owns its session, router and isolated preview.
 * @stability unstable
 * @since 0.0.1
 */
import "./styles.css"
import { BrowserTelemetry } from "@envoyos/react-host/BrowserTelemetry"
import { Launch } from "@envoyos/react-host/Launch"
import { useOwner } from "@envoyos/react-host/Owner"
import { previewState } from "@envoyos/react-host/Preview"
import { origins } from "@envoyos/react/Branding"
import { onCaughtError } from "@envoyos/telemetry-browser/CaughtErrors"
import { initializeTheme } from "@envoyos/ui/theme-preference"
import { Effect } from "effect"
import { lazy, type ReactNode, Suspense, useEffect } from "react"
import { createRoot } from "react-dom/client"

import { rememberSetup, setupReturn } from "./features/connections/model/setupReturn.ts"
import { OpeningWorkspace } from "./features/shell/components/ScreenState.tsx"
import { type Scenario, scenarios } from "./preview/scenarios.ts"

initializeTheme("account")

const container = document.getElementById("root")
if (!container) throw new Error("index.html has no #root element")

const root = createRoot(container, { onCaughtError })
const setupLink = /^\/applications\/[a-z0-9-]+$/.test(location.pathname) &&
  /^#setup=[a-f0-9-]{36}$/.test(location.hash)
// The gate only returns one of the keys it was given.
const scenario = previewState("console", scenarios, true, setupLink) as Scenario | null
const origin = origins("app").api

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

const start = Effect.gen(function*() {
  if (!scenario && location.hostname === "localhost") {
    root.render(<Denied />)
    return
  }
  if (scenario) {
    root.render(opening)
    // The build ships the preview as a bundle of its own, with its own React, so it takes over the container.
    const { start } = yield* Effect.tryPromise(() => import("./preview/root.tsx"))
    root.unmount()
    start(container, scenario)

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
  // The document already started the bootstrap read, so the signed-in app downloads while it runs.
  const { connect, Console } = yield* Effect.tryPromise(() => import("./App.tsx"))

  root.render(
    <Launch
      surface="console"
      opening={opening}
      signedOut={<ConsoleEntry />}
      unavailable={(fallback) => <ConsoleEntry fallback={fallback} />}
    >
      {(session) => (
        <>
          <Console
            create={() => connect(origin, session)}
            scenario={scenario}
            origin={origin}
            hourCycle={session.format.hourCycle}
            denied={<Denied />}
            controls={null}
          />
          <BrowserTelemetry origin={origin} csrf={session.csrf} revision={session.revision} />
        </>
      )}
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
