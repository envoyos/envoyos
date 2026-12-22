/**
 * One step of a run or automation timeline.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { StatusMark } from "@envoyos/ui/status"
import type { ReactNode } from "react"

import { display } from "../lib/displayValue.ts"
import { statusKind } from "./Status.tsx"

/**
 * A step's name, outcome mark and time, joined to the next step by a line.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimelineStep({ name, outcome, at, children }: {
  name: string
  outcome: string
  at: unknown
  children?: ReactNode
}) {
  const format = useFormat()
  return (
    <li className="relative grid grid-cols-[14px_minmax(0,1fr)] items-start gap-2.5 pb-4 text-xs last:pb-0 before:absolute before:top-[19px] before:bottom-[3px] before:left-[6.5px] before:w-px before:bg-hairline last:before:hidden">
      <span className="grid h-4 place-items-center">
        {outcome ? <StatusMark kind={statusKind(outcome)} /> : <span className="size-2 rounded-full bg-icon-muted" />}
      </span>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-medium wrap-anywhere">{name}</span>
        {outcome && outcome.toLowerCase() !== name.toLowerCase() && <span className="text-fg-muted">{outcome}</span>}
        {children}
        {typeof at === "number" && (
          <time className="ml-auto tabular-nums text-fg-muted" title={format.dateTime(at, { seconds: true })}>
            {display("at", at, format).replace(/^Today at /, "")}
          </time>
        )}
      </div>
    </li>
  )
}
