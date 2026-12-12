import { createFileRoute } from "@tanstack/react-router"
import { SavedScreen } from "../../../features/library/screens/SavedScreen.tsx"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/library/saved")({
  head: () => ({ meta: [{ title: pageTitle("Saved") }] }),
  component: SavedScreen
})
