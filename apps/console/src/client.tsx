import { Preferences } from "@envoyos/react-host/Preferences"
/**
 * Console owns its session, router and isolated preview.
 * @stability unstable
 * @since 0.0.1
 */
import "./styles.css"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { PreviewPanel, previewState } from "@envoyos/react-host/Preview"
import { installation, origins } from "@envoyos/react/Branding"
import { bindTheme, initializeTheme } from "@envoyos/ui/theme"
import { RouterProvider } from "@tanstack/react-router"
import { Effect } from "effect"
import { createRoot } from "react-dom/client"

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
  large: "Large list"
}
const scenario = previewState("console", scenarios, true)
const origin = origins("app").api
const consoleName = installation?.apps.console?.name ?? "Console"
const controls = scenario && <PreviewPanel app="Console" scenarios={scenarios} state={scenario} />

function Denied() {
  return (
    <main className="grid min-h-dvh justify-items-center content-center gap-4 text-[13px] [&_h1]:text-[22px] [&_h1]:font-semibold [&_a]:rounded-full [&_a]:bg-fg [&_a]:text-bg [&_a]:px-6 [&_a]:py-2">
      <IdentityMark app="console" size={50} />
      <h1>{installation?.apps.console?.title ?? consoleName}</h1>
      {scenario
        ? <p>Owner access required</p>
        : location.hostname === "localhost"
        ? <a href="?preview">Preview Console</a>
        : <a href={origin + "/system/login?destination=console"}>Sign in to {consoleName}</a>}
    </main>
  )
}

function mount(operator: ReturnType<typeof bind>) {
  const router = getRouter({ operator, scenario, origin })
  const { Boundary } = operator.runtime

  root.render(
    <>
      <Boundary denied={<Denied />}>
        <Preferences theme={bindTheme} surface="console" preview={!!scenario}>
          <RouterProvider router={router} />
        </Preferences>
      </Boundary>
      {controls}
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
    const { preview } = yield* Effect.tryPromise(() => import("./preview/install.ts"))
    mount(preview(scenario))
    return
  }

  const { connect } = yield* Effect.tryPromise(() => import("./lib/atomRegistry.ts"))
  const operator = yield* connect(origin)
  mount(operator)
})

root.render(
  <div
    className="grid min-h-dvh justify-items-center content-center gap-4 text-[13px] [&_h1]:text-[22px] [&_h1]:font-semibold [&_a]:rounded-full [&_a]:bg-fg [&_a]:text-bg [&_a]:px-6 [&_a]:py-2"
    role="status"
  >
    Opening {consoleName}…
  </div>
)
Effect.runFork(start.pipe(Effect.catch(() => Effect.sync(() => root.render(<Denied />)))))
