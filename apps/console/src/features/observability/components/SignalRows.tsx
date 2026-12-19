/**
 * Compact operator history with direct trace and log navigation.
 * @stability unstable
 * @since 0.0.1
 */
import { ArrowUpRightIcon } from "@envoyos/ui/icons"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry, humanize, keyedRows, keyOf, title } from "../../../lib/records.ts"

const clock = new Intl.DateTimeFormat(undefined, {
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
})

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
export function SignalRows({ rows }: { rows: ReadonlyArray<Entry> }) {
  const { view, href } = useScreen()
  const traces = view.page === "traces" || view.page === "errors"
  const reports = rows[0]?.section === "Reported"
  const peak = Math.max(1, ...rows.map((row) => Number(row.durationMs ?? 0)))

  return (
    <div className="mx-3 @min-[720px]:mx-[22px] overflow-auto rounded-xl border border-hairline">
      <table
        aria-label={reports ? "Internal reports" : traces ? "Trace results" : "Log entries"}
        className="@max-[820px]:block @max-[820px]:[&_thead]:sr-only @max-[820px]:[&_tbody]:block @max-[820px]:[&_tbody_tr]:grid @max-[820px]:[&_tbody_tr]:grid-cols-[minmax(0,1fr)_auto] @max-[820px]:[&_tbody_tr]:py-2 @max-[820px]:[&_td]:py-1! @max-[820px]:[&_td:first-child]:col-span-2 @max-[820px]:[&_td:last-child]:w-auto @max-[820px]:[&_td:last-child_a]:block @max-[820px]:[&_td:last-child_a]:max-w-32 w-full text-left text-xs tabular-nums [&_th]:bg-panel [&_th]:font-medium [&_th]:text-fg-muted [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-2.5 [&_td]:min-w-0"
      >
        <thead>
          <tr>
            <th>Operation</th>
            <th>{traces ? "Result" : "Level"}</th>
            <th>App</th>
            <th>Local time</th>
            {!reports && <th>{traces ? "Duration" : "Trace"}</th>}
          </tr>
        </thead>
        <tbody>
          {keyedRows(rows).map(({ row, key }) => {
            const span = !traces && typeof row.span === "string" ? "&span=" + encodeURIComponent(row.span) : ""
            const trace = typeof row.trace === "string" ? href("traces", row.trace) + span : undefined
            const at = Number(row.at)
            const operation = title(row)
            const label = operationName(operation)

            return (
              <tr
                key={key}
                aria-selected={!traces && keyOf(row) === view.id}
                className="relative border-t border-hairline hover:bg-hover motion-safe:transition-colors focus-within:bg-selected aria-selected:bg-selected"
              >
                <td>
                  {traces && !trace ? <span className="font-medium wrap-anywhere" title={operation}>{label}</span> : (
                    <a
                      data-record
                      className="block max-w-96 truncate text-[13px] font-medium after:absolute after:inset-0"
                      title={operation}
                      href={traces ? trace : href("logs", keyOf(row))}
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
                </td>
                <td>
                  <Status row={{ status: row.outcome ?? row.severity ?? "Unknown" }} />
                </td>
                <td>
                  <span className="relative flex items-center gap-2 truncate text-fg-muted w-fit max-w-full">
                    {row.app ? <AppLink app={String(row.app)} /> : display("app", row.app)}
                  </span>
                </td>
                <td>
                  <time className="text-fg-muted whitespace-nowrap" title={at ? new Date(at).toISOString() : undefined}>
                    {at ? clock.format(at) : "—"}
                  </time>
                </td>
                {!reports && (
                  <td className={traces ? "w-44" : "w-32"}>
                    {traces
                      ? typeof row.durationMs === "number" ?
                        (
                          <span className="flex items-center gap-2">
                            <span className="h-1.5 flex-1 rounded bg-field">
                              <span
                                className={row.outcome === "failed"
                                  ? "block h-full rounded bg-danger"
                                  : "block h-full rounded bg-accent-solid"}
                                style={{ width: Number(row.durationMs) / peak * 100 + "%" }}
                              />
                            </span>
                            {display("durationMs", row.durationMs)}
                          </span>
                        ) :
                        <span className="text-fg-muted">—</span>
                      : trace
                      ? (
                        <a
                          href={trace}
                          title={String(row.trace)}
                          className="relative inline-flex items-center gap-1 text-fg-muted hover:text-fg hover:underline"
                        >
                          Open trace <ArrowUpRightIcon size={13} />
                        </a>
                      )
                      : <span>—</span>}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
