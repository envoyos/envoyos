import { History } from "@envoyos/api/Installations"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Button } from "@envoyos/ui/button"
import { DownloadIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { useState } from "react"
import { StatusValue } from "../../../components/Status.tsx"
import { humanize } from "../../../lib/records.ts"
import { installationHistory } from "../atoms/installations.ts"

function HistoryList({ history, slug }: { history: typeof History.Type; slug: string }) {
  const [filter, setFilter] = useState("")
  const events = history.events.filter((event) =>
    [...Object.values(event), humanize(event.action)].join(" ").toLowerCase().includes(filter.trim().toLowerCase())
  )
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ application: slug, ...history, events }, null, 2)], { type: "application/json" })
    )
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = slug + "-audit.json"
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <section className="grid min-w-0 gap-3">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h3 className="font-medium">Audit history</h3>
          <p className="text-xs text-fg-muted">
            {history.retentionDays === null ? "No retention period set" : history.retentionDays + " days of retention"}
            {history.events.length >= 1000 && " (latest 1,000 events)"}
          </p>
        </div>
        <Input
          className="w-52 max-w-full"
          type="search"
          aria-label="Filter audit history"
          placeholder="Search events or people"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Button variant="secondary" size="sm" disabled={!events.length} onClick={download}>
          <DownloadIcon size={14} />Export JSON
        </Button>
      </header>
      <div className="divide-y divide-hairline rounded-lg border border-hairline">
        {!events.length && (
          <p className="p-4 text-fg-muted">{filter ? "No matching events." : "No events recorded yet."}</p>
        )}
        {events.map((event) => (
          <details className="text-xs" key={event.requestId + event.action + event.at}>
            <summary className="cursor-pointer rounded-lg p-3 hover:bg-hover">
              <span className="ml-1 inline-flex w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 align-middle">
                <span className="font-medium" title={event.action}>{humanize(event.action)}</span>
                <span className="mr-auto break-all text-fg-muted">{event.actor}</span>
                <StatusValue name={event.outcome} />
                <time className="tabular-nums text-fg-muted">{new Date(event.at).toLocaleString()}</time>
              </span>
            </summary>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-4 pb-4 wrap-anywhere [&_dt]:text-fg-muted">
              <dt>Reason</dt>
              <dd>{event.reason}</dd>
              <dt>Target</dt>
              <dd>{event.target}</dd>
              <dt>Revision</dt>
              <dd>{event.previousRevision} → {event.revision}</dd>
              <dt>Grants</dt>
              <dd className="font-mono">{event.grants.join(", ") || "None"}</dd>
              <dt>Release digest</dt>
              <dd className="font-mono">{event.digest}</dd>
              <dt>Request ID</dt>
              <dd className="font-mono">{event.requestId}</dd>
            </dl>
          </details>
        ))}
      </div>
    </section>
  )
}

function LiveHistory({ id, slug }: { id: InstallationId; slug: string }) {
  const query = installationHistory(id)
  const result = useAtomValue(query)
  const refresh = useAtomRefresh(query)
  if (result._tag === "Failure") {
    return (
      <div role="alert">
        Couldn’t load audit history. <Button variant="ghost" size="sm" onClick={() => refresh()}>Retry</Button>
      </div>
    )
  }
  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Loading audit history">
        <HistoryList history={{ retentionDays: 30, events: [] }} slug={slug} />
      </Skeleton>
    )
  }
  return <HistoryList history={result.value} slug={slug} />
}

/** @internal */
export function InstallationHistory(
  { id, slug, audit, preview }: { id: InstallationId; slug: string; audit: unknown; preview: boolean }
) {
  if (!preview) return <LiveHistory id={id} slug={slug} />
  return Schema.is(History)(audit) ? <HistoryList history={audit} slug={slug} /> : null
}
