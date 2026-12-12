import { createFileRoute } from "@tanstack/react-router"
import { devicesAtom } from "../../../features/settings/atoms/settings.ts"
import { DevicesScreen } from "../../../features/settings/screens/DevicesScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/devices")({
  head: () => ({ meta: [{ title: pageTitle("Devices") }] }),
  loader: () => preload([devicesAtom]),
  component: DevicesScreen
})
