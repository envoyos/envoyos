import { useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"

/** One part of what is used: its name, how much, and its colour (a CSS colour or token). */
export interface UsagePart {
  readonly key: string
  readonly label: string
  readonly value: number
  readonly colour: string
}

const BYTES = ["bytes", "KB", "MB", "GB", "TB"] as const
const ONE_DECIMAL = new Intl.NumberFormat("en", { maximumFractionDigits: 1 })

/** Bytes as people read them, in powers of 1024: "0 bytes", "412 KB", "1.3 GB". */
export const formatBytes = (bytes: number): string => {
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTES.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${unit === 0 ? value : ONE_DECIMAL.format(value)} ${BYTES[unit]}`
}

function Segment({ part, limit }: { readonly part: UsagePart; readonly limit: number }) {
  const style = useMemo(
    () => ({ width: `${Math.min(100, (part.value / limit) * 100)}%`, background: part.colour }),
    [limit, part]
  )
  return <span className="h-full transition-[width] duration-500 ease-snappy" style={style} />
}

function Dot({ colour }: { readonly colour: string }) {
  const style = useMemo(() => ({ background: colour }), [colour])
  return <i className="size-2 shrink-0 rounded-full" style={style} />
}

/**
 * How much of a limit is used, split into its parts: the total against the limit over a bar where each part takes
 * its share in its colour, then a legend with each part's amount. `format` writes the amounts (bytes by default).
 */
export function UsageBar({
  parts,
  limit,
  format = formatBytes,
  label = "Storage used",
  className
}: {
  readonly parts: ReadonlyArray<UsagePart>
  readonly limit: number
  readonly format?: (value: number) => string
  /** The meter's accessible name. */
  readonly label?: string
  readonly className?: string
}) {
  const used = parts.reduce((sum, part) => sum + part.value, 0)
  const ratio = limit === 0 ? 0 : used / limit
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-[22px] leading-7 font-semibold tracking-[-0.03em] text-fg tabular">
          {format(used)}
          <span className="ms-1.5 text-[14px] font-normal tracking-normal text-fg-muted">of {format(limit)}</span>
        </span>
        <span className={cn("text-[13px] leading-[18px] tabular", ratio >= 0.9 ? "text-danger-fg" : "text-fg-muted")}>
          {Math.min(100, Math.round(ratio * 100))}% used
        </span>
      </div>
      <div
        // The bar is drawn from spans (a <meter> can't hold parts), so it takes the meter role with the total as its value.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="meter"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-valuetext={`${format(used)} of ${format(limit)}`}
        aria-label={label}
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-field-2"
      >
        {parts.filter((part) => part.value > 0).map((part) => <Segment key={part.key} part={part} limit={limit} />)}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] leading-[18px]">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-1.5">
            <Dot colour={part.colour} />
            <span className="text-fg">{part.label}</span>
            <span className="text-fg-muted tabular">{format(part.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
