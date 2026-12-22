/**
 * The panel's Observability section: controls that put the telemetry sources, their delivery, logs, traces and error
 * reports into each state the Logs, Traces, Metrics and Errors pages show, each through an action from
 * `actions/observability.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { dispatchAtom, stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, type ChoiceOption, Group, Row } from "@envoyos/preview/PanelControls"
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"

import {
  acknowledgeErrors,
  recordTrace,
  reportError,
  setDelivery,
  setFreshness,
  setProvider,
  writeLog
} from "../actions/observability.ts"
import type { Delivery, Freshness, ObservabilitySlice } from "../world/observability.ts"
import type { World } from "../world/World.ts"

const freshness: ReadonlyArray<ChoiceOption<Freshness>> = [
  { value: "current", label: "Reporting" },
  { value: "stale", label: "Stale" },
  { value: "empty", label: "No data yet" }
]

const delivery: ReadonlyArray<ChoiceOption<Delivery>> = [
  { value: "healthy", label: "Healthy" },
  { value: "degraded", label: "Degraded" },
  { value: "failing", label: "Failing" }
]

const providers: ReadonlyArray<ChoiceOption<ObservabilitySlice["provider"]>> = [
  { value: "axiom", label: "Axiom" },
  { value: "local", label: "This server" }
]

/**
 * The Observability section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ObservabilitySection() {
  const world = worldOf<World>(useAtomValue(stateAtom))
  const dispatch = useAtomSet(dispatchAtom("observability"))
  const { observability } = world
  // New rows go to the first installed app, so an app filter on the pages shows them too.
  const app = world.cast.platform.apps[0]?.slug ?? "system"

  return (
    <>
      <Group title="Sources" hint="Stale keeps the last values with their age; no data yet is a new install.">
        <Choice
          label="Telemetry"
          value={observability.freshness}
          options={freshness}
          onChange={(value) => dispatch(setFreshness(value))}
        />
        <Choice
          label="Delivery"
          value={observability.delivery}
          options={delivery}
          onChange={(value) => dispatch(setDelivery(value))}
        />
        <Choice
          label="Destination"
          value={observability.provider}
          options={providers}
          onChange={(value) => dispatch(setProvider(value))}
        />
      </Group>
      <Group title="Live" hint="Each row reaches the open page through the live stream.">
        <Row label="Log line">
          <Act entry={writeLog(app, "info")}>Info</Act>
          <Act entry={writeLog(app, "warning")}>Warning</Act>
          <Act entry={writeLog(app, "error")} tone="danger">Error</Act>
        </Row>
        <Row label="Trace">
          <Act entry={recordTrace(app, false)}>Fast request</Act>
          <Act entry={recordTrace(app, true)} tone="danger">Failed sync</Act>
        </Row>
      </Group>
      <Group title="Errors" hint={observability.faults.length + " reported errors on the Errors page."}>
        <Row label="Report">
          <Act entry={reportError(app, "Sync account", "Authorization expired")} tone="danger">Report an error</Act>
          <Act entry={acknowledgeErrors()}>Acknowledge all</Act>
        </Row>
      </Group>
    </>
  )
}
