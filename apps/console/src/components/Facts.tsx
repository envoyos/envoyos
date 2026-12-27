/**
 * The facts under a record's name, and the folded details that follow its content.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"
import type { ReactNode } from "react"

/**
 * A strip of labelled facts: status, app, start and duration. The facts share one row where they fit and wrap in
 * pairs on a phone.
 *
 * ```tsx
 * <Facts>
 *   <Fact label="Status"><StatusValue name={run.status} /></Fact>
 *   <Fact label="Took">40 s</Fact>
 * </Facts>
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Facts({ children }: { children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-hairline bg-hairline text-[13px] @min-[560px]:auto-cols-fr @min-[560px]:grid-flow-col @min-[560px]:grid-cols-none">
        {children}
      </dl>
    </div>
  )
}

/**
 * One fact of a `Facts` strip. The value shares its baseline with the other values.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1 bg-bg px-4 py-3 last:odd:col-span-2 @min-[560px]:last:odd:col-auto">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="flex min-h-5 min-w-0 items-center gap-2 font-medium text-fg tabular-nums wrap-anywhere">
        {children}
      </dd>
    </div>
  )
}

/**
 * The rest of a record, folded: IDs, versions and links the owner rarely needs. Its children are `Detail` rows.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Details({ children }: { children: ReactNode }) {
  return (
    <Disclosure label="Details">
      <dl className="grid gap-2.5 rounded-xl border border-hairline px-4 py-3 text-[13px]">{children}</dl>
    </Disclosure>
  )
}

/**
 * One row of `Details`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[8.5rem_minmax(0,1fr)] items-baseline gap-3">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  )
}
