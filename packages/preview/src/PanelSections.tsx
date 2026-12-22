/**
 * The sections every preview shares: the scenario, the session, passkeys, the live stream and the network per area.
 * Apps list them beside their own sections, in review order.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { Button } from "@envoyos/ui/button"
import { CheckIcon } from "@envoyos/ui/icons"
import { ThemeSwitch } from "@envoyos/ui/theme"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import {
  configureAtom,
  passkeysAtom,
  previewAtom,
  resetAtom,
  settingsAtom,
  stateAtom,
  switchAtom
} from "./PanelAtoms.ts"
import { Choice, type ChoiceOption, Group, Row } from "./PanelControls.tsx"
import * as Settings from "./Settings.ts"

const networkModes: ReadonlyArray<ChoiceOption<Settings.NetworkMode>> = [
  { value: "normal", label: "Normal" },
  { value: "slow", label: "Slow" },
  { value: "loading", label: "Loading" },
  { value: "error", label: "Error" },
  { value: "offline", label: "Offline" },
  { value: "denied", label: "Denied" }
]

const liveModes: ReadonlyArray<ChoiceOption<Settings.LiveMode>> = [
  { value: "connected", label: "Live" },
  { value: "dropped", label: "Dropped" },
  { value: "outdated", label: "Outdated" },
  { value: "signedOut", label: "Signed out" }
]

const passkeyModes: ReadonlyArray<ChoiceOption<Settings.PasskeyMode>> = [
  { value: "approve", label: "Approve" },
  { value: "cancel", label: "Cancel" },
  { value: "unsupported", label: "This browser can't use passkeys" },
  { value: "wrongDevice", label: "This passkey can't be used here" },
  { value: "fails", label: "Fails for another reason" }
]

const changes = (count: number) => count === 1 ? "1 change" : count + " changes"

/**
 * Pick the scenario, undo the changes made on top of it, reload, set the appearance or leave preview.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScenarioSection() {
  const preview = useAtomValue(previewAtom)!
  const { log } = useAtomValue(stateAtom)
  const switchTo = useAtomSet(switchAtom)
  const reset = useAtomSet(resetAtom)
  const { scenario, scenarios } = preview.activation

  return (
    <>
      <Group title="Scenario" hint="Each scenario starts fresh. Changes stay across reloads until you reset them.">
        <div className="grid gap-1">
          {Object.entries(scenarios).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-current={value === scenario ? "true" : undefined}
              onClick={() => switchTo(value)}
              className="flex items-center justify-between rounded-md px-2.5 py-2 text-start text-[13px] hover:bg-hover active:bg-pressed aria-current:bg-selected aria-current:text-ink focus-ring"
            >
              {label}
              {value === scenario && <CheckIcon size={15} />}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Changes" hint={changes(log.length) + " on top of the scenario."}>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={log.length === 0} onClick={() => reset()}>Reset changes</Button>
          <Button size="sm" variant="outline" onClick={() => location.reload()}>Reload</Button>
          <Button size="sm" variant="danger-soft" onClick={() => switchTo(null)}>Leave preview</Button>
        </div>
      </Group>
      <Group title="Appearance">
        <ThemeSwitch className="w-28" />
      </Group>
    </>
  )
}

/**
 * Who the simulated server sees signed in, from the sessions the app connected with.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SessionSection() {
  const { sessions } = useAtomValue(previewAtom)!
  const settings = useAtomValue(settingsAtom)
  const configure = useAtomSet(configureAtom)

  return (
    <Group title="Session" hint="Requests after the change answer as this session.">
      <Choice
        label="Session"
        value={settings.session}
        options={sessions}
        onChange={(session) => configure({ session })}
      />
    </Group>
  )
}

/**
 * What the next passkey prompt does, and the passkeys the software authenticator holds.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PasskeySection() {
  const settings = useAtomValue(settingsAtom)
  const configure = useAtomSet(configureAtom)
  const held = useAtomValue(passkeysAtom)
  const refresh = useAtomRefresh(passkeysAtom)
  const count = AsyncResult.getOrElse(held, () => []).length

  return (
    <Group title="Passkeys" hint="Each prompt reads this when it opens. Passkeys made here stay for this tab.">
      <Choice
        label="Passkey prompt"
        value={settings.passkeys}
        options={passkeyModes}
        onChange={(passkeys) => configure({ passkeys })}
      />
      <div className="flex items-center justify-between text-xs text-fg-muted">
        {count === 1 ? "1 passkey" : count + " passkeys"} in this tab
        <Button size="sm" variant="ghost" onClick={refresh}>Refresh</Button>
      </div>
    </Group>
  )
}

/**
 * How the live stream behaves.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function LiveSection() {
  const settings = useAtomValue(settingsAtom)
  const configure = useAtomSet(configureAtom)

  return (
    <Group
      title="Live updates"
      hint="Dropped shows the reconnecting notice. Outdated closes the stream. Signed out ends the session."
    >
      <Choice
        label="Live updates"
        value={settings.live}
        options={liveModes}
        onChange={(live) => configure({ live })}
      />
    </Group>
  )
}

/**
 * How each API area answers new requests.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NetworkSection() {
  const { areas } = useAtomValue(previewAtom)!
  const settings = useAtomValue(settingsAtom)
  const configure = useAtomSet(configureAtom)

  const setAll = (mode: Settings.NetworkMode) =>
    configure({ network: areas.reduce((next, area) => Settings.setNetwork(next, area.id, mode), settings).network })

  return (
    <Group
      title="Network"
      hint="Slow waits 2.5 seconds. Loading never answers. Error and denied answer the endpoint's own error. Offline fails like a lost connection."
    >
      <Row label="Every area">
        <Choice label="Every area" value={allMode(settings, areas)} options={networkModes} onChange={setAll} />
      </Row>
      {areas.map((area) => (
        <Row key={area.id} label={area.label}>
          <Choice
            label={area.label}
            value={Settings.networkMode(settings, area.id)}
            options={networkModes}
            onChange={(mode) => configure({ network: Settings.setNetwork(settings, area.id, mode).network })}
          />
        </Row>
      ))}
    </Group>
  )
}

const allMode = (settings: Settings.Settings, areas: ReadonlyArray<{ readonly id: string }>) => {
  const modes = new Set(areas.map((area) => Settings.networkMode(settings, area.id)))

  return modes.size === 1 ? [...modes][0]! : "normal"
}
