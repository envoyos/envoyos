/**
 * Compact operator history with direct trace and log navigation.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { outcome, outcomeKind } from "../model/outcome.ts"
import type { Signal } from "../model/signal.ts"

function operationName(route: string) {
  if (route === "/installed/worker") return "App worker request"
  if (route === "/installed/session") return "App session"
  const topic = /^\/system\/telemetry\/([a-z]+)$/.exec(route)?.[1]
  return topic ? humanize(topic) + " request" : route.includes(" ") ? route : humanize(route)
}

/**
 * Compare latency within the current result set and follow a log back to its trace.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SignalRows({ rows, kind }: { rows: ReadonlyArray<Signal>; kind: "traces" | "logs" | "reports" }) {
  const format = useFormat()
  const { view, href } = useScreen()
  const traces = kind !== "logs"
  const reports = kind === "reports"
  const peak = Math.max(1, ...rows.map((row) => row.durationMs ?? 0))

  return (
    <Table
      containerClassName="mx-3 w-auto @min-[720px]:mx-[22px]"
      aria-label={reports ? "Internal reports" : traces ? "Trace results" : "Log entries"}
      className="@max-[820px]:block @max-[820px]:[&_thead]:sr-only @max-[820px]:[&_tbody]:block @max-[820px]:[&_tbody_tr]:grid @max-[820px]:[&_tbody_tr]:grid-cols-[minmax(0,1fr)_auto] @max-[820px]:[&_tbody_tr]:py-2 @max-[820px]:[&_td]:py-1! @max-[820px]:[&_td:first-child]:col-span-2 @max-[820px]:[&_td:last-child]:w-auto @max-[820px]:[&_td:last-child_a]:block @max-[820px]:[&_td:last-child_a]:max-w-32 text-left text-xs tabular-nums [&_td]:h-auto [&_td]:px-3 [&_td]:py-2.5 [&_td]:min-w-0 [&_td]:whitespace-normal"
    >
      <TableHeader>
        <TableRow>
          <TableHead>Operation</TableHead>
          <TableHead>{traces ? "Result" : "Level"}</TableHead>
          <TableHead>App</TableHead>
          <TableHead>Time</TableHead>
          {!reports && <TableHead>{traces ? "Duration" : "Trace"}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const span = !traces && row.span ? "&span=" + encodeURIComponent(row.span) : ""
          const trace = row.trace ? href("traces", row.trace) + span : undefined
          const { at, operation } = row
          const label = operationName(operation)

          return (
            <TableRow
              key={row.id}
              aria-selected={!traces && row.id === view.id}
              className="relative focus-within:bg-selected aria-selected:bg-selected"
            >
              <TableCell>
                {traces && !trace ? <span className="font-medium wrap-anywhere" title={operation}>{label}</span> : (
                  <a
                    data-record
                    className="block max-w-96 truncate text-[13px] font-medium after:absolute after:inset-0"
                    title={operation}
                    href={traces ? trace : href("logs", row.id)}
                  >
                    {label}
                  </a>
                )}
                {(!!row.reason || (!!row.service && row.service !== "all")) && (
                  <span className="mt-0.5 flex max-w-96 gap-2 text-fg-muted text-[11px]">
                    {typeof row.service === "string" && row.service !== "all" && (
                      <span className="truncate" title={row.service}>{humanize(row.service)}</span>
                    )}
                    {typeof row.reason === "string" && (
                      <span className="truncate" title={row.reason}>{row.reason}</span>
                    )}
                  </span>
                )}
              </TableCell>
              <TableCell>
                <StatusValue name={row.outcome || "Unknown"} kind={outcomeKind(row.outcome)} />
              </TableCell>
              <TableCell>
                <span className="relative flex items-center gap-2 truncate text-fg-muted w-fit max-w-full">
                  {row.app ? <AppLink app={row.app} /> : display("app", row.app, format)}
                </span>
              </TableCell>
              <TableCell>
                <time
                  className="text-fg-muted whitespace-nowrap"
                  dateTime={at ? new Date(at).toISOString() : undefined}
                  title={at ? format.dateTime(at, { seconds: true }) : undefined}
                >
                  {at ? format.time(at, { seconds: true }) : "—"}
                </time>
              </TableCell>
              {!reports && (
                <TableCell className={traces ? "w-44" : "w-32"}>
                  {traces
                    ? row.durationMs !== null ?
                      (
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 flex-1 rounded bg-field">
                            <span
                              className={outcome(row.outcome) === "failed"
                                ? "block h-full rounded bg-danger"
                                : "block h-full rounded bg-accent-solid"}
                              style={{ width: row.durationMs / peak * 100 + "%" }}
                            />
                          </span>
                          {display("durationMs", row.durationMs, format)}
                        </span>
                      ) :
                      <span className="text-fg-muted">—</span>
                    : trace
                    ? (
                      <a
                        href={trace}
                        title={row.trace ?? undefined}
                        className="relative inline-flex items-center gap-1 text-fg-muted hover:text-fg hover:underline"
                      >
                        Open trace <ChevronRightIcon size={13} />
                      </a>
                    )
                    : <span>—</span>}
                </TableCell>
              )}
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
