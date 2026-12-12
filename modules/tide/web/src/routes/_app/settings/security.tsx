import { createFileRoute } from "@tanstack/react-router"
import { securityLogAtom } from "../../../features/settings/atoms/settings.ts"
import { SecurityScreen } from "../../../features/settings/screens/SecurityScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/security")({
  head: () => ({ meta: [{ title: pageTitle("Security") }] }),
  loader: () => preload([securityLogAtom("")]),
  component: SecurityScreen
})
