import { createFileRoute } from "@tanstack/react-router"
import { cyclesAtom } from "../../../atoms/cycles.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { devicesAtom, mcpConfigAtom } from "../../../features/settings/atoms/settings.ts"
import { AgentScreen } from "../../../features/settings/screens/AgentScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/agent")({
  head: () => ({ meta: [{ title: pageTitle("Agent") }] }),
  loader: () => preload([mcpConfigAtom, cyclesAtom, devicesAtom, settingsAtom]),
  component: AgentScreen
})
