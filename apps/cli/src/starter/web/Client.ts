/**
 * The generated `web/src/client.tsx` of a data app: read the session, open its registry and mount the router.
 * @stability unstable
 * @since 0.0.1
 */
import { imports } from "./Imports.ts"

/** @internal */
export const client = (id: string, system: boolean) =>
  imports(
    [
      "import { createRuntime } from \"@envoyos/react/Runtime\"",
      system && "import { initializeTheme } from \"@envoyos/ui/theme-preference\"",
      "import { RouterProvider } from \"@tanstack/react-router\"",
      "import { Effect } from \"effect\"",
      "import { FetchHttpClient } from \"effect/http\"",
      "import { StrictMode } from \"react\"",
      "import { createRoot } from \"react-dom/client\""
    ],
    [
      "import { apiConnectionAtom } from \"./lib/api.ts\"",
      "import { readSession, watchSession } from \"./lib/session.ts\"",
      "import { getRouter } from \"./router.tsx\""
    ]
  ) +
  `import "./style.css"
${system ? "\ninitializeTheme()\n" : ""}
const root = createRoot(document.getElementById("root")!)

const start = Effect.gen(function*() {
  // The development server trusts loopback callers, so only a production build signs in.
  const session = import.meta.env.PROD ? yield* readSession : undefined
  const workspace = new URL(location.href).searchParams.get("workspace")
  const runtime = createRuntime({
    app: ${JSON.stringify(id)},
    principal: session?.actor.id ?? "local",
    grantRevision: session ? session.revision + ":" + (session.grant?.revision ?? 0) : "local",
    ...session && { session }
  })

  runtime.registry.set(apiConnectionAtom, { workspace, ...session && { csrf: session.csrf } })
  if (session) yield* Effect.forkDetach(watchSession(session, runtime.revoke))

  root.render(
    <StrictMode>
      <runtime.Boundary denied={<p role="alert">Your access changed. Reload the page to continue.</p>}>
        <RouterProvider router={getRouter(runtime.registry)} />
      </runtime.Boundary>
    </StrictMode>
  )
})

Effect.runFork(start.pipe(
  Effect.provide(FetchHttpClient.layer),
  Effect.tapCause(Effect.logError),
  Effect.catch(() =>
    Effect.sync(() => root.render(<p role="alert">Couldn’t open notes. Reload the page to try again.</p>))
  )
))
`
