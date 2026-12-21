import { createFileRoute } from "@tanstack/react-router"
import { CredentialsScreen } from "../../features/access/screens/CredentialsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/credentials")({
  staticData: { page: "credentials", detailPage: true },
  loader: preloadView("credentials"),
  component: CredentialsScreen
})
