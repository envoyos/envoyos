/**
 * Standalone Journal browser entry points. Preview loads only in-memory records.
 * @stability unstable
 * @since 0.0.1
 */
import { entryFiles } from "./EntryEditor.ts"

/** @internal */
export const webDependencies: Record<string, string> = {
  "@tailwindcss/vite": "4.3.5",
  "@tanstack/react-form": "1.33.6",
  "@tanstack/react-router": "1.171.0",
  "@tanstack/router-plugin": "1.170.1",
  "@vitejs/plugin-react": "6.3.1",
  "tailwindcss": "4.3.5"
}

/** @internal */
export function webFiles(id: string, name: string, system: boolean): Record<string, string> {
  const title = name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

  return {
    "web/index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <title>${title}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/client.tsx"></script>
  </body>
</html>
`,
    "web/vite.config.ts": `import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig(({ mode }) => ({
  envDir: false,
  plugins: [
    tailwindcss(),
    tanstackRouter({ target: "react", autoCodeSplitting: true, quoteStyle: "double", semicolons: false }),
    react()
  ],
  server: {
    host: "127.0.0.1",
    strictPort: true,
    ...(mode === "preview" ? {} : { proxy: { "/api": "http://127.0.0.1:" + (process.env.API_PORT ?? "4100") } })
  },
  build: { outDir: "../dist/web", emptyOutDir: true }
}))
`,
    "web/src/client.tsx": `import { RouterProvider } from "@tanstack/react-router"
import { createRoot } from "react-dom/client"
import { router } from "./router.tsx"
import "./style.css"
${
  system ?
    `
const scheme = window.matchMedia("(prefers-color-scheme: dark)")
const update = () => document.documentElement.classList.toggle("dark", scheme.matches)
scheme.addEventListener("change", update)
update()
` :
    ""
}
const root = document.getElementById("root")
if (!root) throw new Error("Missing root element")

createRoot(root).render(<RouterProvider router={router} />)
`,
    "web/src/router.tsx": `import { createRouter } from "@tanstack/react-router"
import { routeTree } from "./routeTree.gen.ts"

export const router = createRouter({ routeTree })

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}
`,
    "web/src/routes/__root.tsx": `import { createRootRoute, Outlet } from "@tanstack/react-router"

export const Route = createRootRoute({ component: Outlet })
`,
    "web/src/routes/_app.tsx": `import { createFileRoute, Outlet } from "@tanstack/react-router"
import { runtime } from "../providers/runtime.ts"

export const Route = createFileRoute("/_app")({
  component: () => <runtime.Boundary><Outlet /></runtime.Boundary>
})
`,
    "web/src/routes/_app/index.tsx": `import { createFileRoute } from "@tanstack/react-router"
import { Journal } from "../../features/entries/screens/Journal.tsx"

export const Route = createFileRoute("/_app/")({ component: Journal })
`,
    "web/src/providers/runtime.ts": `import { createRuntime } from "@envoyos/react/Runtime"
import { BrowserSession } from "@envoyos/sdk/Installation"
import { Effect, Schema } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import { preview } from "../preview/install.ts"

const read = Effect.gen(function*() {
  const response = yield* HttpClient.get(location.origin + "/auth/session")
  if (response.status !== 200) return yield* Effect.fail(response.status)
  return yield* Schema.decodeUnknownEffect(BrowserSession)(yield* response.json)
}).pipe(Effect.provide(FetchHttpClient.layer), Effect.result)

const initial = import.meta.env.PROD && !preview ? await Effect.runPromise(read) : undefined
if (initial?._tag === "Failure") {
  if (initial.failure === 401) location.replace("/auth/login")
  document.body.textContent = initial.failure === 403 ? "This journal is private." :
    initial.failure === 401 ? "Signing in…" : "Unable to verify your session. Reload to retry."
  throw new Error("Session unavailable")
}
export const session = initial?.success
export const runtime = createRuntime({
  app: ${JSON.stringify(id)},
  principal: session?.actor.id ?? (preview ? "preview" : "local"),
  grantRevision: String(session?.revision ?? 1),
  session
})

if (session) {
  document.title = session.name
  if (session.icon) {
    const icon = document.createElement("link")
    icon.rel = "icon"
    icon.href = session.icon
    document.head.append(icon)
  }
  const verify = () => Effect.runFork(Effect.gen(function*() {
    const result = yield* read
    if (result._tag === "Failure" || result.success.csrf !== session.csrf || result.success.revision !== session.revision) {
      runtime.revoke()
      location.reload()
    }
  }))
  window.addEventListener("focus", verify)
  window.addEventListener("online", verify)
}
`,
    "web/src/style.css": `@import "${system ? "@envoyos/ui/system.css" : "tailwindcss"}";
@source "./";

@layer base {
  body {
    min-height: 100dvh;
    background: #faf9f6;
    color: #292823;
    font: 15px/1.55 system-ui, sans-serif;
  }
  button:enabled { cursor: pointer; }
  :focus-visible { outline: 2px solid #8574c6; outline-offset: 3px; }
  @media (prefers-color-scheme: dark) {
    body { background: #191918; color: #eeede8; color-scheme: dark; }
  }
}
`,
    "web/src/components/Button.tsx": system
      ? `export { Button } from "@envoyos/ui/button"
`
      : `import type { ComponentProps } from "react"

export function Button({ variant = "primary", ...props }: ComponentProps<"button"> & {
  variant?: "primary" | "ghost" | "danger"
}) {
  const colors = {
    primary: "bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-900",
    ghost: "hover:bg-stone-500/10",
    danger: "bg-red-700 text-white"
  }
  return (
    <button className={"rounded-full px-4 py-2 text-sm font-medium disabled:opacity-45 " + colors[variant]} {...props} />
  )
}
`,
    "web/src/preview/install.ts": `export const preview = import.meta.env.MODE === "preview"
  ? (await import("./actions.ts")).preview
  : undefined
`,
    "web/src/preview/world/entries.ts": `import type { Entry } from "../../../../shared/Api.ts"

export const entries: Array<typeof Entry.Type> = [
  {
    id: "a17fea74-46ad-4731-9161-f929236b011b",
    title: "The walk home",
    content: "Took the long way back through the market. The book stall is open again on Sundays.",
    updatedAt: Date.now() - 3600000
  },
  {
    id: "707cff9e-3992-43c8-9288-2d65c3b5519c",
    title: "Saturday morning",
    content: "Pick up the film rolls, return the atlas, and stop at the bakery before ten.",
    updatedAt: Date.now() - 86400000
  }
]
`,
    "web/src/preview/actions.ts": `import { Clock, Effect } from "effect"
import { EntryMissing, type Draft } from "../../../shared/Api.ts"
import { entries } from "./world/entries.ts"

export const preview = {
  list: () => Effect.sync(() => [...entries]),
  save: Effect.fn("Preview.save")(function*(draft: typeof Draft.Type, id?: string) {
    const index = entries.findIndex((entry) => entry.id === id)
    if (id && index === -1) return yield* new EntryMissing({ id })

    const entry = { ...draft, id: id ?? crypto.randomUUID(), updatedAt: yield* Clock.currentTimeMillis }
    if (index >= 0) entries.splice(index, 1)
    entries.unshift(entry)
    return entry
  }),
  remove: Effect.fn("Preview.remove")(function*(id: string) {
    const index = entries.findIndex((entry) => entry.id === id)
    if (index === -1) return yield* new EntryMissing({ id })
    entries.splice(index, 1)
    return { id }
  })
}
`,
    "web/src/features/entries/atoms/entries.ts": `import { Effect } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { Api, type Draft } from "../../../../../shared/Api.ts"
import { preview } from "../../../preview/install.ts"
import { runtime, session } from "../../../providers/runtime.ts"

const api = HttpApiClient.make(Api, {
  baseUrl: location.origin,
  transformClient: (client) => session
    ? HttpClient.mapRequest(client, HttpClientRequest.setHeader("x-csrf", session.csrf))
    : client
})

export const entries = runtime.query("entries", () =>
  preview ? preview.list() : api.pipe(Effect.flatMap((client) => client.entries.list()))
)("all")

export const save = runtime.mutation(
  Effect.fn("Journal.save")(function*({ draft, id }: { draft: typeof Draft.Type; id: string | undefined }) {
    if (preview) return yield* preview.save(draft, id)

    const { entries } = yield* api
    return id
      ? yield* entries.update({ params: { id }, payload: draft })
      : yield* entries.create({ payload: draft })
  }),
  [entries]
)

export const remove = runtime.mutation(
  Effect.fn("Journal.remove")(function*(id: string) {
    if (preview) return yield* preview.remove(id)
    return yield* (yield* api).entries.remove({ params: { id } })
  }),
  [entries]
)
`,
    ...entryFiles
  }
}
