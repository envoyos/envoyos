import { createFileRoute } from "@tanstack/react-router"
import { settingsAtom } from "../../../atoms/settings.ts"
import { GeneralScreen } from "../../../features/settings/screens/GeneralScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/general")({
  head: () => ({ meta: [{ title: pageTitle("Appearance") }] }),
  loader: () => preload([settingsAtom]),
  component: GeneralScreen
})
