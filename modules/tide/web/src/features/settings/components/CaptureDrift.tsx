import type { UnknownOperation } from "@envoyos/tide-domain/capture/CaptureHealth"
import type { OperationDrift } from "@envoyos/tide-domain/capture/Drift"
import { Badge } from "@envoyos/tide-ui/badge"
import * as DateTime from "effect/DateTime"
import { appName } from "../../../lib/identity.ts"
import { agoWords } from "../model/words.ts"

const LIST = "mb-3.5 grid grid-cols-[minmax(0,1fr)] gap-3 border-s border-divider ps-4"

/**
 * What X changed, as capture health shows it: each operation tide can't fully read any more (since when, how many of
 * its latest capture's items failed, the first error, and the next step), then the requests on pages tide reads whose
 * operation it doesn't know (where, how often, and X's query id).
 */
export function CaptureDrift({ drift, unknown, now }: {
  readonly drift: ReadonlyArray<OperationDrift>
  readonly unknown: ReadonlyArray<UnknownOperation>
  readonly now: number
}) {
  if (drift.length === 0 && unknown.length === 0) return null
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1 py-3.5 not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]">
      {drift.length === 0 ? null : (
        <>
          <h3 className="text-[14px] leading-7 font-medium text-fg">What {appName} couldn't read</h3>
          <ul className={LIST} aria-label={`Operations ${appName} couldn't read`}>
            {drift.map((operation) => (
              <li
                key={operation.operation}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 text-[13px] leading-[18px]"
              >
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <code className="font-mono font-medium text-fg [overflow-wrap:anywhere]">{operation.operation}</code>
                  {operation.broken ?
                    <Badge tone="danger" size="sm">X changed it</Badge> :
                    <Badge tone="paused" size="sm">Some failures</Badge>}
                  <span className="text-fg-muted tabular">
                    {operation.failed} of {operation.total} failed in the latest capture
                    {operation.streak > 1 ? `, ${operation.streak} in a row` : ""}
                    {operation.since === null ?
                      "" :
                      `, since ${agoWords(DateTime.toDateUtc(operation.since), new Date(now))}`}
                  </span>
                </span>
                {operation.firstFailure === null ?
                  null :
                  (
                    <span className="truncate font-mono text-[12px] text-fg-muted" title={operation.firstFailure}>
                      {operation.firstFailure}
                    </span>
                  )}
              </li>
            ))}
          </ul>
          <p className="text-[13px] leading-[19px] text-fg-muted">
            Every capture is kept, so nothing is lost. Once the parser reads it again, rebuild those captures with{" "}
            <code className="font-mono text-fg">reparse --below</code> and the new parser version.
          </p>
        </>
      )}
      {unknown.length === 0 ? null : (
        <>
          <h3 className="mt-2 text-[14px] leading-7 font-medium text-fg">Requests {appName} doesn't know</h3>
          <p className="text-[13px] leading-[19px] text-fg-muted">
            Pages {appName} reads asked X for these. If one replaced an operation {appName} reads, it can be added.
          </p>
          <ul className={LIST} aria-label={`Requests ${appName} doesn't know`}>
            {unknown.map((operation) => (
              <li
                key={operation.operation}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 text-[13px] leading-[18px]"
              >
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <code className="font-mono font-medium text-fg [overflow-wrap:anywhere]">{operation.operation}</code>
                  <span className="text-fg-muted tabular">
                    {operation.count} {operation.count === 1 ? "time" : "times"} on{" "}
                    {operation.pageKinds.join(", ")}, last{" "}
                    {agoWords(DateTime.toDateUtc(operation.lastSeenAt), new Date(now))}
                  </span>
                </span>
                <span className="truncate font-mono text-[12px] text-fg-muted" title={operation.pagePaths.join(" ")}>
                  {operation.pagePaths.slice(0, 3).join(" ")}
                  {operation.queryId === null ? "" : ` (query ${operation.queryId})`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
