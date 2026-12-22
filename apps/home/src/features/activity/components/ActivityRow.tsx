/**
 * One event in the timeline: when, which app, what happened, and the record it is about.
 * @stability unstable
 * @since 0.0.1
 */
import "../activity.css"
import type { ActivityEvent } from "@envoyos/api/Activity"
import type { Resolution } from "@envoyos/sdk/References"
import { CopyButton } from "@envoyos/ui/copy-button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ReferenceChip } from "@envoyos/ui/reference-chip"

import { eventLabel } from "../model/labels.ts"

/**
 * The row for `event`. Without `resolution` the chip reads unavailable. The raw event name copies for support and
 * automations.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivityRow({ event, resolution }: {
  readonly event: ActivityEvent
  readonly resolution: Resolution | undefined
}) {
  const format = useFormat()
  return (
    <li className="grid gap-1.5 py-3 sm:grid-cols-[10rem_1fr_auto] sm:items-center sm:gap-4">
      <time dateTime={new Date(event.occurred).toISOString()} className="text-xs text-fg-muted tabular-nums">
        {format.dateTime(event.occurred)}
      </time>
      <div className="grid min-w-0 gap-1">
        <p className="text-sm">
          {eventLabel(event.topic)} in <span className="font-medium">{event.appName}</span>
        </p>
        <ReferenceChip
          state={resolution?.state ?? "unavailable"}
          title={resolution?.title}
          app={resolution?.app.name ?? event.appName}
          icon={resolution?.app.icon}
          href={resolution?.url}
          stale={resolution?.stale}
        />
      </div>
      <CopyButton value={event.name} label={"Copy " + event.name} copiedLabel="Copied" iconOnly size="sm" />
    </li>
  )
}
