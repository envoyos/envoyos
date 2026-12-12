/**
 * Local interactive examples. No example holds a production client.
 * @stability unstable
 * @since 0.0.1
 */
import { createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider } from "@tanstack/react-router"
import { createRoot } from "react-dom/client"

import { CopyValue } from "@envoyos/ui/Actions"
import "@envoyos/ui/styles.css"
import "./catalog.css"
import { examples } from "./Examples.tsx"

const pages = Object.keys(examples)

function Catalog() {
  return (
    <div className="catalog">
      <header>
        <strong>EnvoyOS · UI</strong>
        <label>
          Theme{" "}
          <select
            defaultValue=""
            onChange={(event) => {
              document.documentElement.dataset.theme = event.currentTarget.value
            }}
          >
            <option value="">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </header>
      <nav>{pages.map((page) => <Link key={page} to="/$page" params={{ page }}>{page}</Link>)}</nav>
      <main>
        <Outlet />
      </main>
    </div>
  )
}

function Example({ page }: { page: string }) {
  if (!Object.hasOwn(examples, page)) return <h1>Example unavailable</h1>

  const { component: Screen, source, name } = examples[page as keyof typeof examples]

  return (
    <>
      <h1>{page}</h1>
      <Screen />
      <details>
        <summary>Usage</summary>
        <CopyValue value={"import { " + name + " } from \"@envoyos/ui/" + source + "\""} label="Copy import" />
      </details>
    </>
  )
}

const root = createRootRoute({ component: Catalog })
const index = createRoute({ getParentRoute: () => root, path: "/", component: () => <Example page="Controls" /> })
const detail = createRoute({
  getParentRoute: () => root,
  path: "/$page",
  component: () => <Example page={detail.useParams().page} />
})
const router = createRouter({ routeTree: root.addChildren([index, detail]) })

createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />)
