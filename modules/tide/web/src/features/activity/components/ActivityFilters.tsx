import type { ActivityKind } from "@envoyos/tide-domain/activity/Activity"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { Toggle } from "@envoyos/tide-ui/toggle"
import { useCallback } from "react"
import { type Dwell, DWELLS, KINDS } from "../model/search.ts"

// The inbox's chips: small cards on the canvas, the one picked in the accent.
const CHIP = cn(
  "h-8 shrink-0 rounded-full bg-field px-3 text-[13px] font-medium text-fg-muted",
  "hover:bg-bg-3 hover:text-fg data-pressed:bg-accent-100 data-pressed:text-accent-700 data-pressed:shadow-none",
  "data-pressed:hover:bg-accent-100 dark:data-pressed:text-accent"
)

const ROW = "flex flex-wrap items-center gap-1.5"

function KindChip({
  kind,
  label,
  pressed,
  onKind
}: {
  readonly kind: ActivityKind
  readonly label: string
  readonly pressed: boolean
  readonly onKind: (kind: ActivityKind) => void
}) {
  const press = useCallback(() => onKind(kind), [kind, onKind])
  return <Toggle pressed={pressed} onPressedChange={press} className={CHIP}>{label}</Toggle>
}

/** The timeline's kinds as chips: none pressed shows everything; each press adds or takes away a kind. */
export function KindFilters({
  kinds,
  onClear,
  onKind
}: {
  readonly onClear: () => void
  readonly kinds: ReadonlyArray<ActivityKind> | undefined
  readonly onKind: (kind: ActivityKind) => void
}) {
  return (
    <div role="toolbar" aria-label="Kinds" className={ROW}>
      <Toggle pressed={!kinds?.length} onPressedChange={onClear} className={CHIP}>All</Toggle>
      {KINDS.map(([kind, label]) => (
        <KindChip key={kind} kind={kind} label={label} pressed={kinds?.includes(kind) === true} onKind={onKind} />
      ))}
    </div>
  )
}

/** The reading list's filters: how long a post held the user, and only those read and left alone. */
export function ReadingFilters({
  dwell,
  unengaged,
  onDwell,
  onUnengaged
}: {
  readonly dwell: Dwell
  readonly unengaged: boolean
  readonly onDwell: (dwell: Dwell) => void
  readonly onUnengaged: (unengaged: boolean) => void
}) {
  const change = useCallback((value: unknown) => {
    const picked = DWELLS.find(([each]) => String(each) === value)
    if (picked !== undefined) onDwell(picked[0])
  }, [onDwell])
  return (
    <div role="toolbar" aria-label="Reading filters" className={ROW}>
      <SegmentedControl size="md" value={String(dwell)} onValueChange={change} aria-label="Read for at least">
        {DWELLS.map(([value, label]) => (
          <SegmentedControlItem key={value} value={String(value)} className="px-3 tabular">
            {label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <Toggle pressed={unengaged} onPressedChange={onUnengaged} className={CHIP}>No interaction</Toggle>
    </div>
  )
}
