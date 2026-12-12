/**
 * Keep the shell independent of generated route IDs.
 * @stability unstable
 * @since 0.0.1
 */
import { useRouteContext } from "@tanstack/react-router"
import { Workspace } from "./Workspace.tsx"

/**
 * Use the same operator registry that started the route load.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkspaceRoute() {
  const context = useRouteContext({ from: "__root__" })
  return <Workspace {...context} />
}
