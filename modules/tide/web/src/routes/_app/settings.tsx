import { createFileRoute } from "@tanstack/react-router"
import { HomeScreen } from "../../features/home/screens/HomeScreen.tsx"
import { SettingsFrame } from "../../features/settings/screens/SettingsFrame.tsx"
import { pageTitle } from "../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings")({
  head: () => ({ meta: [{ title: pageTitle("Settings") }] }),
  component: SettingsRoute
})

function SettingsRoute() {
  return (
    <>
      <HomeScreen />
      <SettingsFrame />
    </>
  )
}
