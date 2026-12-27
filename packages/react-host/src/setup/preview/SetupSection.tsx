/**
 * The panel controls for the setup: jump to a situation, and the sample inputs that make a step fail.
 * @stability unstable
 * @since 0.0.1
 */
import { dispatchAtom, stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, Group, Row } from "@envoyos/preview/PanelControls"
import type { Entry } from "@envoyos/preview/Store"
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"

import { setupInputs, type SetupWorld, type Situation, situations } from "./World.ts"

interface Actions {
  readonly showSituation: (situation: Situation) => Entry
  readonly refuseInstall: (refuses: boolean) => Entry
  readonly dismissSetup: (dismissed: boolean) => Entry
}

const names = Object.keys(situations) as ReadonlyArray<Situation>
const inputs = [
  [setupInputs.limited, "is refused"],
  [setupInputs.several, "asks for the account"],
  [setupInputs.hidden, "asks for the account ID"],
  [setupInputs.failing, "fails while saving"]
] as const

/**
 * The setup controls, for a section of the app's panel. `actions` are the app's own setup actions.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupControls({ actions }: { readonly actions: Actions }) {
  const { refuses, state } = worldOf<SetupWorld>(useAtomValue(stateAtom)).setup
  const dispatch = useAtomSet(dispatchAtom("setup.choice"))
  const done = state.steps.filter((item) => item.status === "done").length

  return (
    <>
      <Group title="Situation" hint={done + " of " + state.steps.length + " steps done."}>
        <div className="flex flex-wrap gap-2">
          {names.map((name) => <Act key={name} entry={actions.showSituation(name)}>{situations[name]}</Act>)}
        </div>
        <Row label="Next app install">
          <Choice
            label="Next app install"
            value={refuses ? "fails" : "works"}
            options={[{ value: "works", label: "Works" }, { value: "fails", label: "Fails" }]}
            onChange={(value) => dispatch(actions.refuseInstall(value === "fails"))}
          />
        </Row>
        <Act entry={actions.dismissSetup(!state.dismissed)}>
          {state.dismissed ? "Show the reminder in Console" : "Hide the reminder in Console"}
        </Act>
      </Group>
      <Group title="Sample keys" hint="Any other text works. Type one of these in a key field:">
        <ul className="grid gap-1 text-xs text-fg-muted">
          {inputs.map(([word, answer]) => (
            <li key={word}>
              <code className="text-fg">{word}</code> {answer}
            </li>
          ))}
        </ul>
      </Group>
    </>
  )
}
