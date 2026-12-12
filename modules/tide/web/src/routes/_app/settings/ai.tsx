import { createFileRoute } from "@tanstack/react-router"
import { modelsStatusAtom } from "../../../atoms/models.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { modelsSpendAtom } from "../../../features/settings/atoms/settings.ts"
import { AiScreen } from "../../../features/settings/screens/AiScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/ai")({
  head: () => ({ meta: [{ title: pageTitle("AI") }] }),
  loader: () => preload([modelsStatusAtom, modelsSpendAtom, settingsAtom]),
  component: AiScreen
})
