/**
 * Status example: every status kind as a label and as a pill.
 * @stability unstable
 * @since 0.0.1
 */
import { Status, type StatusKind, statusKinds } from "@envoyos/ui/status"

const LABELS: Record<StatusKind, string> = {
  completed: "Completed",
  canceled: "Canceled",
  progress: "In progress",
  planned: "Planned",
  backlog: "Backlog",
  success: "Success",
  failed: "Failed",
  warning: "Warning",
  waiting: "Waiting",
  paused: "Paused",
  running: "Running",
  info: "Information",
  neutral: "Neutral",
  online: "Online",
  away: "Away",
  offline: "Offline"
}

/**
 * Every status kind as a label and as a pill.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LabelsAndPills() {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      {statusKinds.map((kind) => (
        <div key={kind} className="flex flex-col items-start gap-2 rounded-lg bg-panel p-3">
          <Status kind={kind}>{LABELS[kind]}</Status>
          <Status kind={kind} pill>
            {LABELS[kind]}
          </Status>
        </div>
      ))}
    </div>
  )
}
