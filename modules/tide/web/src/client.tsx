import { Preferences } from "@envoyos/react/Preferences"
import { appName } from "./lib/identity.ts"
import "./styles.css"
import { session } from "@envoyos/react/Runtime"
import { bindTheme, initializeTheme } from "@envoyos/tide-ui/theme"
import { RouterProvider } from "@tanstack/react-router"
import { Effect } from "effect"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Access } from "./components/Access.tsx"
import { apiOrigin } from "./lib/api/origins.ts"
import { bind } from "./lib/atomRegistry.ts"
import { restoreRoute } from "./lib/returnRoute.ts"
import { getRouter } from "./router.tsx"

initializeTheme("account")
const root = createRoot(document.getElementById("root")!)

function mount(principal: string, csrf: string) {
  const Boundary = bind(principal, csrf)
  const router = getRouter()

  // TanStack Router owns the title after the authenticated app mounts.
  document.head.querySelector("title")?.remove()

  root.render(
    <StrictMode>
      <Boundary denied={<Access />}>
        <Preferences theme={bindTheme} surface="tide" preview={!csrf}>
          <RouterProvider router={router} />
        </Preferences>
      </Boundary>
    </StrictMode>
  )
}

const start = Effect.gen(function*() {
  if (import.meta.env.DEV) {
    const { previewScenario } = yield* Effect.tryPromise(() => import("./preview/activation.ts"))
    const scenario = previewScenario()

    if (scenario) {
      const { install } = yield* Effect.tryPromise(() => import("./preview/install.ts"))
      install(scenario)
      return mount("preview", "")
    }
  }

  if (location.hostname === "localhost") return root.render(<Access />)

  const { actor, csrf } = yield* session(apiOrigin + "/tide")
  if (actor.kind !== "owner") return root.render(<Access />)

  yield* restoreRoute
  mount(actor.id, csrf)
})

root.render(<main role="status" className="grid min-h-dvh place-content-center">Opening {appName}…</main>)
Effect.runFork(start.pipe(Effect.catch(() => Effect.sync(() => root.render(<Access />)))))
