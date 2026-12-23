/**
 * The panel's Execution section: put any run into any state, send and settle approvals, back a queue up or drain it,
 * pause and skip schedules, and replay or fail event deliveries. Every control dispatches an action from
 * `actions/execution.ts`, so the screens refresh through the live stream.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, Group, RecordPicker, Row } from "@envoyos/preview/PanelControls"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useState } from "react"

import {
  advanceRun,
  approveRun,
  backUpQueue,
  cancelRun,
  drainQueue,
  failDelivery,
  pauseSchedule,
  rejectRun,
  replayEvent,
  requestApproval,
  resolveJournal,
  retryRun,
  setRunStatus,
  skipSchedule,
  triggerSchedule
} from "../actions/execution.ts"
import type { RunStatus } from "../world/execution.ts"
import type { World } from "../world/World.ts"
import { ButtonRow } from "./ButtonRow.tsx"
import { usePicked } from "./usePicked.ts"

// A picker lists the newest records only, so a heavy history stays usable.
const shown = 30

const statuses: ReadonlyArray<{ readonly value: RunStatus; readonly label: string }> = [
  { value: "failed", label: "Failed" },
  { value: "waiting_capacity", label: "Stuck waiting for capacity" },
  { value: "waiting_signal", label: "Waiting for a signal" },
  { value: "reconciling", label: "Reconciling" },
  { value: "running", label: "Running" },
  { value: "queued", label: "Queued" },
  { value: "timed_out", label: "Timed out" },
  { value: "completed", label: "Completed" }
]

function Runs({ world }: { readonly world: World }) {
  const runs = world.execution.runs.slice(0, shown)
  const [run, pick] = usePicked(runs, (each) => each.id)
  const [status, setStatus] = useState<RunStatus>("failed")

  return (
    <Group title="Runs" hint="A failed run also lands in the inbox. Advance moves a running run 20 percent.">
      <RecordPicker
        label="Run"
        records={runs}
        id={(each) => each.id}
        describe={(each) => each.job + ": " + each.status.replaceAll("_", " ")}
        value={run?.id}
        onChange={pick}
      />
      {run && (
        <>
          <Row label="Put it in this state">
            <Choice label="Run state" value={status} options={statuses} onChange={setStatus} />
          </Row>
          <ButtonRow>
            <Act entry={setRunStatus(run.id, status)}>Apply state</Act>
            <Act entry={advanceRun(run.id)}>Advance</Act>
            <Act entry={retryRun(run.id, "panel-" + world.execution.runs.length)}>Retry</Act>
            <Act entry={resolveJournal(run.id, run.generation, "retry")}>Replay from the journal</Act>
            <Act entry={cancelRun(run.id)} tone="danger">Cancel</Act>
          </ButtonRow>
        </>
      )}
    </Group>
  )
}

function Approvals({ world }: { readonly world: World }) {
  const pending = world.execution.approvals.filter((approval) => approval.decision === null)
  const [approval, pick] = usePicked(pending, (each) => each.id)

  return (
    <Group title="Approvals" hint="A new request arrives on the Approvals page and in the inbox.">
      <ButtonRow>
        <Act entry={requestApproval()}>Send an approval request</Act>
      </ButtonRow>
      <RecordPicker
        label="Approval"
        records={pending}
        id={(each) => each.id}
        describe={(each) => each.job}
        value={approval?.id}
        onChange={pick}
      />
      {approval && (
        <ButtonRow>
          <Act entry={approveRun(approval.id, approval.digest)}>Approve</Act>
          <Act entry={rejectRun(approval.id, approval.digest)} tone="danger">Deny</Act>
        </ButtonRow>
      )}
    </Group>
  )
}

function Queues({ world }: { readonly world: World }) {
  const { policies } = world.execution
  const [policy, pick] = usePicked(policies, (each) => each.app)

  return (
    <Group title="Queues" hint="A backed-up queue shows 25 runs waiting for capacity on the Queues page.">
      <RecordPicker
        label="Queue"
        records={policies}
        id={(each) => each.app}
        describe={(each) => each.name + ": " + each.state}
        value={policy?.app}
        onChange={pick}
      />
      {policy && (
        <ButtonRow>
          <Act entry={backUpQueue(policy.app, true)}>Back it up</Act>
          <Act entry={backUpQueue(policy.app, false)}>Clear the backlog</Act>
          <Act entry={drainQueue(policy.app, "draining")}>Drain</Act>
          <Act entry={drainQueue(policy.app, "active")}>Resume</Act>
        </ButtonRow>
      )}
    </Group>
  )
}

function Schedules({ world }: { readonly world: World }) {
  const schedules = world.execution.schedules.filter((schedule) => !schedule.deleted)
  const [schedule, pick] = usePicked(schedules, (each) => each.id)

  return (
    <Group title="Schedules">
      <RecordPicker
        label="Schedule"
        records={schedules}
        id={(each) => each.id}
        describe={(each) => each.job + (each.paused ? ": paused" : "")}
        value={schedule?.id}
        onChange={pick}
      />
      {schedule && (
        <ButtonRow>
          <Act entry={pauseSchedule(schedule.id, schedule.revision, !schedule.paused)}>
            {schedule.paused ? "Resume" : "Pause"}
          </Act>
          <Act entry={skipSchedule(schedule.id)}>Skip the last run</Act>
          <Act entry={triggerSchedule(schedule.id)}>Run now</Act>
        </ButtonRow>
      )}
    </Group>
  )
}

function Events({ world }: { readonly world: World }) {
  const events = world.execution.events.slice(0, shown)
  const [event, pick] = usePicked(events, (each) => each.id)
  const subscriber = world.execution.deliveries.find((delivery) => delivery.event === event?.id)?.subscriber

  return (
    <Group title="Events" hint="A failed delivery shows on the Events page and in its replay review.">
      <RecordPicker
        label="Event"
        records={events}
        id={(each) => each.id}
        describe={(each) => each.name}
        value={event?.id}
        onChange={pick}
      />
      {event && subscriber && (
        <ButtonRow>
          <Act entry={failDelivery(event.id, subscriber)} tone="danger">Fail its {subscriber} delivery</Act>
          <Act entry={replayEvent(event.id, "Replayed from the preview panel", null)}>Replay it</Act>
        </ButtonRow>
      )}
    </Group>
  )
}

/**
 * The Execution section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ExecutionSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))

  if (world.execution.runs.length === 0 && world.execution.jobs.length === 0) {
    return (
      <Group title="Execution">
        <p className="text-xs text-fg-muted">This scenario has no apps, so nothing runs yet.</p>
      </Group>
    )
  }

  return (
    <>
      <Runs world={world} />
      <Approvals world={world} />
      <Queues world={world} />
      <Schedules world={world} />
      <Events world={world} />
    </>
  )
}
