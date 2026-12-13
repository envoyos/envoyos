import { ProviderMark } from "../../../components/ProviderMark.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry, keyOf, title } from "../../../lib/records.ts"

const clock = new Intl.DateTimeFormat(undefined, {
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  fractionalSecondDigits: 3
})

/**
 * Compare latency within the current result set and follow a log back to its trace.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SignalRows({ rows }: { rows: ReadonlyArray<Entry> }) {
  const { view, href } = useScreen()
  const traces = view.page === "traces"
  const peak = Math.max(1, ...rows.map((row) => Number(row.durationMs ?? 0)))
  const grid = "grid grid-cols-[110px_100px_minmax(190px,1fr)_120px_164px] items-center gap-3 px-5"

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[774px] text-xs tabular-nums">
        <div className={grid + " h-8 bg-panel text-fg-muted"}>
          <span>Local time</span>
          <span>{traces ? "Outcome" : "Level"}</span>
          <span>Operation</span>
          <span>Application</span>
          <span>{traces ? "Duration" : "Trace"}</span>
        </div>
        {rows.map((row, index) => {
          const trace = typeof row.trace === "string" ? href("traces", row.trace) : undefined
          const at = Number(row.at)
          return (
            <div
              key={keyOf(row) + index}
              className={grid + " relative border-b border-hairline/60 py-3 hover:bg-hover focus-within:bg-selected"}
            >
              <time className="font-mono text-fg-muted" title={display("at", at)}>{at ? clock.format(at) : "—"}</time>
              <Status row={{ status: row.outcome ?? "Unknown" }} />
              <a
                data-record
                className="truncate font-mono text-[13px] after:absolute after:inset-0"
                title={title(row)}
                href={traces ? trace : href("logs", keyOf(row))}
              >
                {title(row)}
              </a>
              <span className="flex items-center gap-2 truncate text-fg-muted">
                {row.app === "tide" && <ProviderMark provider="tide" />}
                {display("app", row.app)}
              </span>
              {traces
                ? (
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 flex-1 rounded bg-field">
                      <span
                        className="block h-full rounded bg-accent-solid"
                        style={{ width: Number(row.durationMs) / peak * 100 + "%" }}
                      />
                    </span>
                    {display("durationMs", row.durationMs)}
                  </span>
                )
                : trace
                ? (
                  <a
                    className="relative truncate font-mono text-fg-muted hover:text-fg hover:underline"
                    href={trace}
                    title="Open trace"
                  >
                    {String(row.trace)}
                  </a>
                )
                : <span>—</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
