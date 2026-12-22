/**
 * The history views of a run and a schedule.
 * @stability unstable
 * @since 0.0.1
 */
import { HistoryIcon } from "@envoyos/ui/icons"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { recordedHistory } from "../../../components/RecordHistory.tsx"
import { statusLabel } from "../../../components/Status.tsx"
import { TimelineStep } from "../../../components/TimelineStep.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type DisplayRecord, state } from "../../../lib/displayRecord.ts"
import { ExecutionRows } from "./ExecutionRows.tsx"

/**
 * A run's attempts and progress as timeline steps.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunHistory({ entries }: { entries: ReadonlyArray<DisplayRecord> }) {
  const { href } = useScreen()
  const history = recordedHistory(entries)

  if (!history.length) return null

  return (
    <ApplicationPanel title="Activity" icon={HistoryIcon}>
      <ol className="p-4">
        {history.map((item, index) => {
          const outcome = statusLabel(state(item))
          const name = item.detail ?? item.name ?? (item.machine ? "Attempt " + item.generation : outcome)

          return (
            <TimelineStep
              key={index}
              name={String(name)}
              outcome={outcome}
              at={item.at ?? item.started ?? item.created}
            >
              {typeof item.machine === "string" && /^[a-f0-9-]{36}$/i.test(item.machine) && (
                <a className="focus-ring text-fg-muted hover:underline" href={href("machines", item.machine)}>
                  View machine
                </a>
              )}
            </TimelineStep>
          )
        })}
      </ol>
    </ApplicationPanel>
  )
}

/**
 * The runs a schedule submitted.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScheduledRuns({ entries }: { entries: ReadonlyArray<DisplayRecord> }) {
  const history = recordedHistory(entries)
  if (!history.length) return null

  return (
    <ApplicationPanel title="Scheduled runs" icon={HistoryIcon}>
      <ExecutionRows rows={history} kind="runs" />
    </ApplicationPanel>
  )
}
