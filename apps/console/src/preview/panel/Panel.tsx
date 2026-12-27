/**
 * Console's preview panel: the kit's sections and one section per domain, in review order.
 * @stability unstable
 * @since 0.0.1
 */
import { Pages } from "@envoyos/preview/Pages"
import { Panel, type Section } from "@envoyos/preview/Panel"
import type { Preview } from "@envoyos/preview/PanelAtoms"
import {
  LiveSection,
  NetworkSection,
  PasskeySection,
  ScenarioSection,
  SessionSection
} from "@envoyos/preview/PanelSections"

import { AccessSection } from "./access.tsx"
import { ActivitySection } from "./activity.tsx"
import { ConnectionsSection } from "./connections.tsx"
import { DataSection } from "./data.tsx"
import { ExecutionSection } from "./execution.tsx"
import { IntelligenceSection } from "./intelligence.tsx"
import { ObservabilitySection } from "./observability.tsx"
import { pages } from "./pages.ts"
import { PlatformSection } from "./platform.tsx"
import { SettingsSection } from "./settings.tsx"
import { SetupSection } from "./setup.tsx"

function GoTo() {
  return <Pages pages={pages} />
}

const sections: ReadonlyArray<Section> = [
  { id: "scenario", label: "Scenario", Component: ScenarioSection },
  { id: "pages", label: "Go to", Component: GoTo },
  { id: "setup", label: "Setup", Component: SetupSection },
  { id: "platform", label: "Platform", Component: PlatformSection },
  { id: "settings", label: "Settings", Component: SettingsSection },
  { id: "execution", label: "Execution", Component: ExecutionSection },
  { id: "activity", label: "Activity", Component: ActivitySection },
  { id: "access", label: "Access", Component: AccessSection },
  { id: "data", label: "Data", Component: DataSection },
  { id: "observability", label: "Monitoring", Component: ObservabilitySection },
  { id: "intelligence", label: "AI", Component: IntelligenceSection },
  { id: "connections", label: "Connections", Component: ConnectionsSection },
  { id: "session", label: "Session", Component: SessionSection },
  { id: "passkeys", label: "Passkeys", Component: PasskeySection },
  { id: "live", label: "Live", Component: LiveSection },
  { id: "network", label: "Network", Component: NetworkSection }
]

/**
 * The panel, beside Console. `preview` comes from `start` in `install.ts`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ConsolePanel({ preview }: { readonly preview: Preview }) {
  return <Panel preview={preview} sections={sections} />
}
