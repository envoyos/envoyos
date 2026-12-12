import { createFileRoute } from "@tanstack/react-router"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { captureHealthAtom, devicesAtom } from "../../../features/settings/atoms/settings.ts"
import { ExtensionScreen } from "../../../features/settings/screens/ExtensionScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/extension")({
  head: () => ({ meta: [{ title: pageTitle("Extension") }] }),
  loader: () => preload([accountsAtom, captureHealthAtom, devicesAtom]),
  component: ExtensionScreen
})
