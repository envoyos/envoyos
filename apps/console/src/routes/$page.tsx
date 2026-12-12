/**
 * Resource routes share filters, selection and the inspector.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute, notFound } from "@tanstack/react-router"
import { pages } from "../features/shell/model/pages.ts"
import { WorkspaceRoute } from "../features/shell/screens/WorkspaceRoute.tsx"
import { preloadView } from "../lib/view.ts"

/**
 * Reject unknown resources before reading the operator API.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/$page")({
  beforeLoad: ({ params }) => {
    if (!pages.some(([page]) => page === params.page)) throw notFound()
  },
  loader: preloadView,
  component: WorkspaceRoute
})
