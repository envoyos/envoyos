/**
 * The panel's sections in review order: scenario and pages, Home's own sections, then the kit's.
 * @stability unstable
 * @since 0.0.1
 */
import { Pages } from "@envoyos/preview/Pages"
import type { Section } from "@envoyos/preview/Panel"
import { LiveSection, NetworkSection, ScenarioSection, SessionSection } from "@envoyos/preview/PanelSections"

import { AccountSection } from "./AccountSection.tsx"
import { ActivitySection } from "./ActivitySection.tsx"
import { DesktopSection } from "./DesktopSection.tsx"
import { pages } from "./pages.ts"
import { SetupSection } from "./SetupSection.tsx"

/**
 * Every section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const sections: ReadonlyArray<Section> = [
  { id: "scenario", label: "Scenario", Component: ScenarioSection },
  { id: "pages", label: "Go to", Component: () => <Pages pages={pages} /> },
  { id: "account", label: "Account", Component: AccountSection },
  { id: "setup", label: "First-run setup", Component: SetupSection },
  { id: "desktop", label: "Desktop", Component: DesktopSection },
  { id: "activity", label: "Activity", Component: ActivitySection },
  { id: "session", label: "Session", Component: SessionSection },
  { id: "network", label: "Network", Component: NetworkSection },
  { id: "live", label: "Live", Component: LiveSection }
]
