/**
 * The logs of the selected span.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { logsAtom } from "../atoms/logs.ts"
import { outcomeKind } from "../model/outcome.ts"
import type { Signal } from "../model/signal.ts"

/**
 * Read the trace's logs across every app, because one trace can cross apps. The links drop the app filter for the
 * same reason.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TraceLogs({ current }: { current: Signal }) {
  const format = useFormat()
  const { view, href } = useScreen()
  const trace = current.trace ?? view.id
  const atom = logsAtom({ since: view.since, trace })
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const loaded = Option.getOrUndefined(AsyncResult.value(result))

  if (!loaded && AsyncResult.isFailure(result)) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-fg-muted">
        Couldn’t load logs.
        <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }

  const link = (record = "") => {
    const url = new URL(href("logs", record), location.origin)

    url.searchParams.delete("app")
    url.searchParams.set("trace", trace)

    return url.pathname + url.search
  }
  const entries = loaded?.rows.filter((row) => row.trace === trace && (!row.span || row.span === current.span))

  return (
    <Skeleton<ReadonlyArray<Signal>>
      label="Loading logs"
      data={entries}
      sample={[{
        id: "log",
        source: "local",
        at: Date.now(),
        app: null,
        operation: "Trace operation",
        outcome: "info",
        trace: null,
        span: null,
        parent: null,
        durationMs: null,
        database: null
      }]}
    >
      {(logs) => (
        <div className="grid gap-2 text-xs">
          <a className="inline-flex items-center gap-1 font-medium text-accent hover:underline" href={link()}>
            All logs in trace ({loaded?.truncated ? "newest " : ""}
            {loaded?.rows.length ?? logs.length})
            <ChevronRightIcon size={13} />
          </a>
          {logs.length
            ? logs.map((row) => (
              <a
                key={row.id}
                href={link(row.id)}
                className="rounded-md p-2 wrap-anywhere hover:bg-hover motion-safe:transition-colors"
              >
                <span className="mb-1 flex flex-wrap items-center justify-between gap-2 text-fg-muted">
                  <StatusValue name={row.outcome} kind={outcomeKind(row.outcome)} />
                  <span className="tabular-nums">{display("at", row.at, format)}</span>
                </span>
                {row.operation}
              </a>
            ))
            : <span className="text-fg-muted">No logs for this span in the selected time range.</span>}
        </div>
      )}
    </Skeleton>
  )
}
