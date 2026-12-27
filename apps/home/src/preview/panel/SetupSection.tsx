/**
 * The First-run setup section: starting over, and the sample inputs that make a step fail.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Group } from "@envoyos/preview/PanelControls"
import { useAtomValue } from "@envoyos/react/Runtime"

import { dismissSetup, restartSetup } from "../actions/setup.ts"
import { setupInputs } from "../world/setup.ts"
import type { World } from "../world/World.ts"

/**
 * The First-run setup section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupSection() {
  const { state } = worldOf<World>(useAtomValue(stateAtom)).setup
  const done = state.steps.filter((item) => item.status === "done").length

  return (
    <Group
      title="Setup steps"
      hint={done + " of " + state.steps.length + " done. A token with “" + setupInputs.limited +
        "” is refused, one with “" + setupInputs.several + "” asks for the account, and one with “" +
        setupInputs.failing + "” fails in the apply."}
    >
      <div className="flex flex-wrap gap-2">
        <Act entry={restartSetup()}>Start over</Act>
        <Act entry={dismissSetup(!state.dismissed)}>{state.dismissed ? "Open it again" : "Close it"}</Act>
      </div>
    </Group>
  )
}
