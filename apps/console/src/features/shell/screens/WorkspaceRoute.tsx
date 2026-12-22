/**
 * Keep the shell independent of generated route IDs.
 * @stability unstable
 * @since 0.0.1
 */
import { Outlet, useRouteContext, useRouterState } from "@tanstack/react-router"

import { Workspace } from "./Workspace.tsx"

/**
 * Use the same operator registry that started the route load.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkspaceRoute() {
  const context = useRouteContext({ from: "__root__" })
  const review = useRouterState({
    select: ({ location }) => location.pathname === "/mcp" && new URLSearchParams(location.searchStr).has("authorize")
  })
  if (review) return <Outlet />

  return <Workspace {...context} />
}
