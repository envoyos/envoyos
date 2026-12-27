/**
 * What a trace was, before its steps.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"

import { Fact, Facts } from "../../../components/Facts.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { display } from "../../../lib/displayValue.ts"
import { operationName } from "../model/operationName.ts"
import { outcomeKind } from "../model/outcome.ts"
import type { Signal } from "../model/signal.ts"
import { traceTiming } from "../model/traceTiming.ts"

/**
 * The name of the step that began the trace, then its result, app, start, length and number of steps.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TraceHeader({ rows }: { rows: ReadonlyArray<Signal> }) {
  const format = useFormat()
  const { root, start, total, timed, failed } = traceTiming(rows)

  if (!root) return null

  return (
    <header className="grid gap-4 px-3 pt-4 pb-1 @min-[720px]:px-[22px]">
      <div className="flex min-w-0 items-center gap-2">
        {root.app && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-panel shadow-hairline">
            <AppMark app={root.app} />
          </span>
        )}
        <h2 className="min-w-0 text-lg font-[550] tracking-tight wrap-anywhere" title={root.operation}>
          {operationName(root.operation)}
        </h2>
      </div>
      <Facts>
        <Fact label="Status">
          <StatusValue name={root.outcome || "Unknown"} kind={outcomeKind(root.outcome)} />
        </Fact>
        <Fact label="Application">
          {root.app ? <AppLink app={root.app} /> : display("app", root.app, format)}
        </Fact>
        <Fact label="Started">
          <time dateTime={new Date(start).toISOString()}>{format.dateTime(start, { seconds: true })}</time>
        </Fact>
        <Fact label="Took">{timed ? display("durationMs", total, format) : "Unknown"}</Fact>
        <Fact label="Steps">
          {rows.length}
          {failed > 0 && <span className="font-normal text-danger-fg">{failed} failed</span>}
        </Fact>
      </Facts>
    </header>
  )
}
