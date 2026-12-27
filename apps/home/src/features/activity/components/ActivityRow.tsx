/**
 * One event in the timeline: which app, what happened, the record it is about, and when.
 * @stability unstable
 * @since 0.0.1
 */
import "../activity.css"
import type { ActivityEvent } from "@envoyos/api/Activity"
import { AppArtwork } from "@envoyos/react-host/AppArtwork"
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
    <li className="group flex min-h-14 items-center gap-3 px-4 py-2.5">
      <span aria-hidden="true" className="grid size-7 shrink-0 overflow-hidden rounded-lg">
        <AppArtwork id={event.app} name={event.appName} src={resolution?.app.icon} />
      </span>
      <div className="grid min-w-0 flex-1 justify-items-start gap-1">
        <p className="max-w-full truncate text-fg-muted">
          <span className="font-medium text-ink">{eventLabel(event.topic)}</span> in {event.appName}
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
      <CopyButton
        value={event.name}
        label={"Copy " + event.name}
        copiedLabel="Copied"
        iconOnly
        size="sm"
        className="opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
      />
      <time
        dateTime={new Date(event.occurred).toISOString()}
        title={format.dateTime(event.occurred)}
        className="shrink-0 text-xs text-fg-muted tabular-nums"
      >
        {format.time(event.occurred)}
      </time>
    </li>
  )
}
