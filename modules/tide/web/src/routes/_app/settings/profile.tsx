import { createFileRoute } from "@tanstack/react-router"
import { currentUserAtom } from "../../../atoms/session.ts"
import { ProfileScreen } from "../../../features/settings/screens/ProfileScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/profile")({
  head: () => ({ meta: [{ title: pageTitle("Profile") }] }),
  loader: () => preload([currentUserAtom]),
  component: ProfileScreen
})
