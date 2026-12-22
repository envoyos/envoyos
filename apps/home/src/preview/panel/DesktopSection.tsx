/**
 * The Desktop section: put any app into its open, updating or failed state. The launcher, the feeds and the guest
 * desktop change at once, through the live stream.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, type ChoiceOption, Group, RecordPicker } from "@envoyos/preview/PanelControls"
import { SessionSection } from "@envoyos/preview/PanelSections"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useState } from "react"

import { setAppState } from "../actions/desktop.ts"
import type { AppState } from "../world/desktop.ts"
import type { World } from "../world/World.ts"

const states: ReadonlyArray<ChoiceOption<AppState>> = [
  { value: "open", label: "Open" },
  { value: "updating", label: "Updating" },
  { value: "failed", label: "Failed" }
]

/**
 * The Desktop section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DesktopSection() {
  const { desktop } = worldOf<World>(useAtomValue(stateAtom))
  const [chosen, pick] = useState<string>()
  const app = desktop.apps.find((candidate) => candidate.id === chosen) ?? desktop.apps[0]
  const [state, setState] = useState<AppState>("failed")

  return (
    <>
      <Group title="Apps" hint="A failed app writes a failed run and a notice. A guest stops seeing it.">
        <RecordPicker
          label="App"
          records={desktop.apps}
          id={(candidate) => candidate.id}
          describe={(candidate) => candidate.name + ", " + candidate.state}
          value={app?.id}
          onChange={pick}
        />
        {app && (
          <>
            <Choice label="State" value={state} options={states} onChange={setState} />
            <Act entry={setAppState(app.id, state)} tone={state === "failed" ? "danger" : "default"}>
              Set {app.name} to {state}
            </Act>
          </>
        )}
      </Group>
      <SessionSection />
    </>
  )
}
