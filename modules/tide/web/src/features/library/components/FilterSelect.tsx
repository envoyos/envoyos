import { cn } from "@envoyos/tide-ui/lib/cn"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger } from "@envoyos/tide-ui/select"
import { useCallback } from "react"

const ANY = "__any"

/** A filter as a pill: its name muted, the value picked strong; the accent once it is on. */
export const PILL = cn(
  "h-9 w-auto shrink-0 gap-1.5 rounded-full bg-bg ps-3.5 pe-3 shadow-hairline dark:bg-bg-2 dark:shadow-none",
  "data-on:bg-accent-100 data-on:text-accent-700 data-on:shadow-none dark:data-on:text-accent"
)

/**
 * One filter of a toolbar: a pill that opens its choices, with "Any" first to turn it off. `value` is `undefined`
 * while the filter is off.
 */
export function FilterSelect<A extends string | number>({
  label,
  value,
  choices,
  anyLabel = "Any",
  onChange
}: {
  readonly label: string
  readonly value: A | undefined
  readonly choices: ReadonlyArray<readonly [A, string]>
  readonly anyLabel?: string
  readonly onChange: (value: A | undefined) => void
}) {
  const picked = choices.find(([choice]) => choice === value)
  const change = useCallback((next: unknown) => {
    const found = choices.find(([choice]) => String(choice) === next)
    onChange(found?.[0])
  }, [choices, onChange])

  return (
    <Select value={picked === undefined ? ANY : String(picked[0])} onValueChange={change}>
      <SelectTrigger
        size="sm"
        aria-label={`${label}: ${picked?.[1] ?? anyLabel}`}
        data-on={picked === undefined ? undefined : ""}
        className={PILL}
      >
        <span className={cn("text-fg-muted", picked !== undefined && "text-current opacity-80")}>{label}:</span>
        <span className="font-medium">{picked?.[1] ?? anyLabel}</span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{anyLabel}</SelectItem>
        <SelectSeparator />
        {choices.map(([choice, text]) => <SelectItem key={String(choice)} value={String(choice)}>{text}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
