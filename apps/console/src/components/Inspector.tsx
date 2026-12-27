/**
 * Selected resource, related work and operator controls.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel, AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import { X } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Skeleton } from "@envoyos/ui/skeleton"
import { AsyncResult, Atom } from "effect/reactivity"
import { type ReactNode, useEffect, useRef } from "react"

import { useRecordName } from "../hooks/useRecordName.ts"
import { type DisplayRecord, title } from "../lib/displayRecord.ts"
import type { Href, RecordView } from "../lib/listing.ts"
import type { View } from "../lib/routeView.ts"
import { RecordHistory } from "./RecordHistory.tsx"
import { RecordProperties } from "./RecordProperties.tsx"
import { Status } from "./Status.tsx"

const noHistory = Atom.make(AsyncResult.success<ReadonlyArray<DisplayRecord>>([]))

/**
 * Escape returns to the list. Links retain the selected time window.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Inspector<Row extends DisplayRecord>(
  { row, record = {}, view, href, close, fullPage, related = noHistory, controls, children }: {
    children?: ReactNode | ((trace: string) => ReactNode)
    /** How the page frames its record. */
    record?: RecordView<Row> | undefined
    fullPage: boolean
    /** The record's history. Without it, the inspector shows none. */
    related?: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<DisplayRecord>, unknown>> | undefined
    /** The record's actions, which the feature binds to its own writes. */
    controls?: ReactNode
    row: Row
    view: View
    href: Href
    close: () => void
  }
) {
  const result = useAtomValue(related)
  const refresh = useAtomRefresh(related)
  const activity = result._tag === "Success" ? result.value : []
  const trace = String(row.trace ?? activity.find((item) => item.trace)?.trace ?? "").split(":")[0]
  const compact = record.layout === "compact"
  const { Mark, Identity, Facts, Details, History = RecordHistory } = record
  const name = record.name?.(row) ?? title(row)
  const heading = useRef<HTMLHeadingElement>(null)
  const exit = useRef<HTMLButtonElement>(null)
  // A record with its own page is that page's heading, and the header links back to its list.
  const Heading = fullPage ? "h1" : "h2"
  useRecordName(fullPage ? name : undefined)

  useEffect(() => {
    const target = fullPage ? heading.current : exit.current
    target?.focus({ preventScroll: true })
  }, [fullPage, view.id])

  return (
    <aside
      className={fullPage
        ? "absolute inset-0 overflow-auto overscroll-contain wrap-anywhere bg-bg px-[max(1rem,calc((100%-840px)/2))] pt-3 pb-20"
        : "console-inspector"}
      aria-label="Properties"
    >
      {!fullPage && (
        <header className="flex items-center justify-between h-11 text-xs text-fg-muted">
          Properties<IconButton ref={exit} aria-label="Close properties" onClick={close}>
            <X size={16} />
          </IconButton>
        </header>
      )}
      {typeof row.provider === "string" && !Mark && <ProviderMark provider={row.provider} />}
      <div
        className={compact
          ? "mt-1 mb-3 flex flex-wrap items-center justify-between gap-2"
          : "flex flex-wrap items-center justify-between gap-3 mt-3 mb-4"}
      >
        <div className="flex min-w-0 items-center gap-2">
          {Facts && typeof row.app === "string" && row.app !== title(row) && (
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-panel shadow-hairline">
              <AppMark app={row.app} />
            </span>
          )}
          <Heading
            ref={heading}
            tabIndex={-1}
            className="flex items-center gap-2 min-w-0 text-lg font-[550] tracking-tight wrap-anywhere outline-none"
          >
            {Mark && <Mark row={row} />}
            {title(row) === row.app ? <AppLabel app={title(row)} /> : name}
          </Heading>
          {Identity && <Identity row={row} />}
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          {controls}
          {!Facts && <Status row={row} />}
        </div>
      </div>
      {Facts && (
        <div className="mb-4">
          <Facts row={row} />
        </div>
      )}
      {row.failure != null && (
        <p
          className={record.alert
            ? "mb-4 rounded-lg bg-danger-tint px-4 py-3 text-danger-fg"
            : "text-fg-muted my-2.5 leading-relaxed"}
        >
          {record.failure ? record.failure(String(row.failure)) : String(row.failure)}
        </p>
      )}
      {typeof row.summary === "string" && (
        <p className="my-3 max-w-prose whitespace-pre-line leading-relaxed text-fg-muted">{row.summary}</p>
      )}
      <div className="mb-5 empty:hidden">{typeof children === "function" ? children(trace) : children}</div>
      {record.properties !== false && (
        <RecordProperties
          row={row}
          href={href}
          trace={trace}
          shown={record.properties}
          units={record.units}
          compact={compact}
        />
      )}
      {History && (activity.length > 0 || result._tag === "Initial") && (
        <Skeleton<ReadonlyArray<DisplayRecord>>
          label="Loading activity"
          id={"history-" + view.page}
          data={result._tag === "Success" ? activity : undefined}
          sample={["Request received", "Processing", "Completed"].map((name) => ({ name, at: Date.now() }))}
        >
          {(entries) => <History entries={entries} row={row} />}
        </Skeleton>
      )}
      {History && result._tag === "Failure" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 py-3 text-fg-muted">
          Couldn’t load activity.
          <Button variant="secondary" size="sm" onClick={refresh}>Try again</Button>
        </div>
      )}
      {Details && (
        <div className="mt-4">
          <Details row={row} trace={trace} />
        </div>
      )}
    </aside>
  )
}
