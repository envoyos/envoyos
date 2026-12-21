import { createFileRoute } from "@tanstack/react-router"
import { AuditScreen } from "../../features/access/screens/AuditScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/audit")({
  staticData: { page: "audit" },
  loader: preloadView("audit"),
  component: AuditScreen
})
