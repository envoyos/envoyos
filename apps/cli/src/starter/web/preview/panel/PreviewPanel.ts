/**
 * The generated `web/src/preview/panel/PreviewPanel.tsx`: the panel's sections in review order.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/panel/PreviewPanel.tsx`.
 * @internal
 */
export const previewPanel = `import { Pages } from "@envoyos/preview/Pages"
import { Panel, type Section } from "@envoyos/preview/Panel"
import type { Preview } from "@envoyos/preview/PanelAtoms"
import { LiveSection, NetworkSection, ScenarioSection, SessionSection } from "@envoyos/preview/PanelSections"

import { NotesSection } from "./NotesSection.tsx"
import { pages } from "./pages.ts"
import { SharingSection } from "./SharingSection.tsx"
import "./panel.css"

// The app signs in with no passkey, so the kit's Passkeys section is left out.
const sections: ReadonlyArray<Section> = [
  { id: "scenario", label: "Scenario", Component: ScenarioSection },
  { id: "pages", label: "Go to", Component: () => <Pages pages={pages} /> },
  { id: "notes", label: "Notes", Component: NotesSection },
  { id: "sharing", label: "Sharing", Component: SharingSection },
  { id: "session", label: "Session", Component: SessionSection },
  { id: "network", label: "Network", Component: NetworkSection },
  { id: "live", label: "Live", Component: LiveSection }
]

export function PreviewPanel({ preview }: { readonly preview: Preview }) {
  return <Panel preview={preview} sections={sections} />
}
`
