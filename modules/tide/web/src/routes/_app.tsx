import { createFileRoute, useLocation } from "@tanstack/react-router"
import { useState } from "react"
import { AskSheet } from "../features/ask/components/AskSheet.tsx"
import { homeWaitingAtom } from "../features/home/atoms/home.ts"
import { SETTINGS_SECTIONS } from "../features/settings/model/sections.ts"
import { SettingsOrigin } from "../features/settings/screens/SettingsFrame.tsx"
import { AppShell } from "../features/shell/screens/AppShell.tsx"

// The palette's Settings group: each section, matched by what it holds too.
const LINKS = SETTINGS_SECTIONS.map((section) => ({
  to: section.to,
  label: section.label,
  keywords: section.description.toLowerCase().split(/[\s,]+/)
}))

// Signed-in screens render in the browser only: they need the session cookie and the live stream.
export const Route = createFileRoute("/_app")({
  component: AppRoute
})

const ASK = <AskSheet />

function AppRoute() {
  const index = useLocation({
    select: (location) => location.pathname.startsWith("/settings") ? null : location.state.__TSR_index
  })
  const [origin, setOrigin] = useState(index)
  if (index !== null && index !== origin) setOrigin(index)
  return (
    <SettingsOrigin value={origin}>
      <AppShell waitingCountAtom={homeWaitingAtom} links={LINKS} ask={ASK} />
    </SettingsOrigin>
  )
}
