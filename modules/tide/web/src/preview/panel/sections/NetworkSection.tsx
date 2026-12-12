// What goes wrong: the live stream's state, and each part of the API slowed, hung or failing.
import { useCallback } from "react"
import { NETWORK_AREAS } from "../../network.ts"
import type { LiveMode, NetworkMode } from "../../store.ts"
import { Choice, Group, Row, usePreview } from "../controls.tsx"

const NETWORK_MODES: ReadonlyArray<{ readonly value: NetworkMode; readonly label: string }> = [
  { value: "normal", label: "Normal" },
  { value: "slow", label: "Slow" },
  { value: "loading", label: "Loading" },
  { value: "error", label: "Error" }
]

const LIVE_MODES: ReadonlyArray<{ readonly value: LiveMode; readonly label: string }> = [
  { value: "connected", label: "Live" },
  { value: "dropped", label: "Dropped" },
  { value: "outdated", label: "Outdated" },
  { value: "signedOut", label: "Signed out" }
]

function AreaRow({ area }: Readonly<{ area: (typeof NETWORK_AREAS)[number] }>) {
  const store = usePreview()
  const change = useCallback((mode: NetworkMode) => store.setNetwork(area.id, mode), [store, area.id])
  return (
    <Row label={area.label}>
      <Choice<NetworkMode>
        label={area.label}
        value={store.settings.network[area.id] ?? "normal"}
        options={NETWORK_MODES}
        onChange={change}
      />
    </Row>
  )
}

export function NetworkSection() {
  const store = usePreview()
  const changeLive = useCallback((mode: LiveMode) => store.set("live", mode), [store])

  return (
    <>
      <Group
        title="Live stream"
        hint="What the connection note sees. Outdated asks for a reload; signed out ends your session everywhere."
      >
        <Choice<LiveMode> label="Live stream" value={store.settings.live} options={LIVE_MODES} onChange={changeLive} />
      </Group>
      <Group
        title="Requests"
        hint="Slow waits 2.5 s, Loading never answers (skeletons), Error fails like a lost connection. New requests only: reload or move to read again."
      >
        {NETWORK_AREAS.map((area) => <AreaRow key={area.id} area={area} />)}
      </Group>
    </>
  )
}
