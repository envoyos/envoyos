/**
 * Browser-only operator routes.
 * @stability unstable
 * @since 0.0.1
 */
import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router"
import type { ReactElement } from "react"
import { Workspace } from "./features/shell/screens/Workspace.tsx"
import type { bind } from "./lib/atomRegistry.ts"
import { listView, parseRoute } from "./routes/view.ts"

/**
 * Start the same atom the screen observes without blocking navigation.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function getRouter(
  operator: ReturnType<typeof bind>,
  scenario: string | null,
  origin: string,
  Denied: () => ReactElement
) {
  const root = createRootRoute()
  const index = createRoute({
    getParentRoute: () => root,
    path: "$",
    loader: ({ location }) => {
      const { view } = parseRoute(location.href)
      operator.runtime.registry.get(operator.list(listView(view)).atom)
    },
    component: () => <Workspace operator={operator} scenario={scenario} origin={origin} />
  })
  return createRouter({
    routeTree: root.addChildren([index]),
    defaultNotFoundComponent: Denied,
    defaultPreload: "intent"
  })
}
