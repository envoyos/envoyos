/**
 * Selected resource, related work and operator controls.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import { ArrowLeftIcon, X } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Skeleton } from "@envoyos/ui/skeleton"
import { AsyncResult, Atom } from "effect/reactivity"
import { type ReactNode, useEffect, useRef } from "react"

import { DeviceMark } from "../features/access/components/DeviceMark.tsx"
import { MachineIcon, MachineIdentity } from "../features/platform/components/MachineIdentity.tsx"
import { machineIcon } from "../features/platform/model/machine.ts"
import type { Page } from "../features/shell/model/pages.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { type DisplayRecord, recordName, title } from "../lib/displayRecord.ts"
import type { View } from "../lib/routeView.ts"
import { RecordHistory } from "./RecordHistory.tsx"
import { AppLink } from "./RecordLinks.tsx"
import { RecordProperties } from "./RecordProperties.tsx"
import { Status } from "./Status.tsx"

const noHistory = Atom.make(AsyncResult.success<ReadonlyArray<DisplayRecord>>([]))

/**
 * Escape returns to the list. Links retain the selected time window.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Inspector(
  { operator, row, view, href, close, fullPage, related = noHistory, controls, children, properties }: {
    children?: ReactNode | ((trace: string) => ReactNode)
    /** The fields the properties view shows. */
    properties?: ReadonlyArray<string> | undefined
    fullPage: boolean
    /** The record's history. Without it, the inspector shows none. */
    related?: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<DisplayRecord>, unknown>> | undefined
    /** The record's actions, which the feature binds to its own writes. */
    controls?: ReactNode
    operator: ReturnType<typeof bind>
    row: DisplayRecord
    view: View
    href: (page: Page, id?: string) => string
    close: () => void
  }
) {
  const result = useAtomValue(related)
  const refresh = useAtomRefresh(related)
  const activity = result._tag === "Success" ? result.value : []
  const trace = String(row.trace ?? activity.find((item) => item.trace)?.trace ?? "").split(":")[0]
  const audit = view.page === "audit"
  const execution = view.page === "workflows" || view.page === "runs" || view.page === "schedules"
  const exit = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    exit.current?.focus({ preventScroll: true })
  }, [view.id])

  return (
    <aside
      className={fullPage
        ? "absolute inset-0 overflow-auto overscroll-contain wrap-anywhere bg-bg px-[max(1rem,calc((100%-840px)/2))] pt-3 pb-20"
        : "console-inspector"}
      aria-label="Properties"
    >
      <header className="flex items-center justify-between h-11 text-xs text-fg-muted">
        {fullPage ?
          (
            <Button variant="ghost" size="sm" className="-ml-2" ref={exit} onClick={close}>
              <ArrowLeftIcon size={14} />Back
            </Button>
          ) :
          (
            <>
              Properties<IconButton ref={exit} aria-label="Close properties" onClick={close}>
                <X size={16} />
              </IconButton>
            </>
          )}
      </header>
      {typeof row.provider === "string" && <ProviderMark provider={row.provider} />}
      <div
        className={audit
          ? "mt-1 mb-3 flex flex-wrap items-center justify-between gap-2"
          : "flex flex-wrap items-center justify-between gap-3 mt-3 mb-4"}
      >
        <div className={execution ? "grid min-w-0 gap-1.5" : "flex min-w-0 items-center gap-2"}>
          <h2 className="flex items-center gap-2 min-w-0 text-lg font-[550] tracking-tight wrap-anywhere">
            {view.page === "devices" && <DeviceMark kind={row.kind} />}
            {view.page === "machines" && <MachineIcon row={row} size={20} />}
            {title(row) === row.app ? <AppLabel app={title(row)} /> : recordName(view.page, row)}
          </h2>
          {execution && typeof row.app === "string" && row.app !== title(row) && (
            <span className="flex min-w-0 items-center gap-2 text-xs text-fg-muted">
              Application <AppLink app={row.app} />
            </span>
          )}
          {view.page === "machines" && (
            <MachineIdentity
              machine={{ id: String(row.id), name: title(row), icon: machineIcon(row.icon) }}
              preview={operator.preview}
            />
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          {controls}
          <Status row={row} />
        </div>
      </div>
      {row.failure != null && (
        <p
          className={view.page === "runs"
            ? "mb-4 rounded-lg bg-danger-tint px-4 py-3 text-danger-fg"
            : "text-fg-muted my-2.5 leading-relaxed"}
        >
          {String(row.failure)}
        </p>
      )}
      {typeof row.summary === "string" && (
        <p className="my-3 max-w-prose whitespace-pre-line leading-relaxed text-fg-muted">{row.summary}</p>
      )}
      <div className="mb-5 empty:hidden">{typeof children === "function" ? children(trace) : children}</div>
      {!execution && view.page !== "machines" && view.page !== "deployments" && view.page !== "devices" && (
        <RecordProperties row={row} view={view} href={href} trace={trace} shown={properties} />
      )}
      {view.page !== "machines" && (activity.length > 0 || result._tag === "Initial") && (
        <Skeleton<ReadonlyArray<DisplayRecord>>
          label="Loading activity"
          id={"history-" + view.page}
          data={result._tag === "Success" ? activity : undefined}
          sample={["Request received", "Processing", "Completed"].map((name) => ({ name, at: Date.now() }))}
        >
          {(entries) => <RecordHistory entries={entries} view={view} href={href} />}
        </Skeleton>
      )}
      {view.page !== "machines" && result._tag === "Failure" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 py-3 text-fg-muted">
          Couldn’t load activity.
          <Button variant="secondary" size="sm" onClick={refresh}>Try again</Button>
        </div>
      )}
    </aside>
  )
}
