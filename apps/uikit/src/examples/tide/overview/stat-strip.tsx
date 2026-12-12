import type { ReactNode } from "react"

import { cn } from "@envoyos/ui/lib/cn"

/** One number in a strip: what it measures, the value, and an optional line under it. */
export interface Stat {
  readonly label: string
  /** Often a `Figure`, so it rolls when it changes. */
  readonly value: ReactNode
  readonly detail?: ReactNode
}

/**
 * A few numbers side by side, split by hairlines (Aave's stat strip): an account's followers, change, last capture
 * and waiting suggestions. Two across on a phone, one row from `sm` up.
 */
export function StatStrip({ stats, className }: { readonly stats: ReadonlyArray<Stat>; readonly className?: string }) {
  return (
    <dl
      data-slot="stat-strip"
      className={cn(
        "grid grid-cols-2 gap-y-4 sm:flex sm:gap-y-0 sm:divide-x sm:divide-hairline dark:sm:divide-border",
        className
      )}
    >
      {stats.map((stat, index) => (
        <div
          key={stat.label}
          className={cn(
            "flex min-w-0 flex-col gap-1 pe-4 sm:flex-1 sm:px-5 sm:first:ps-0 sm:last:pe-0",
            index % 2 === 1 && "max-sm:border-s max-sm:border-hairline max-sm:ps-4 dark:max-sm:border-border"
          )}
        >
          <dt className="truncate text-[13px] leading-[18px] text-fg-muted">{stat.label}</dt>
          <dd className="flex flex-col gap-0.5">
            <span className="text-[22px] leading-7 font-semibold tracking-[-0.02em] text-fg tabular">{stat.value}</span>
            {stat.detail === undefined ?
              null :
              <span className="truncate text-[13px] leading-[18px] text-fg-muted">{stat.detail}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
