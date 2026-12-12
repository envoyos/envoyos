// Adapted from calendarcn (src/components/calendar-header.tsx: CalendarHeader, CalendarNavigation and the view
// switcher), MIT License, Copyright (c) 2026 Victor Nogueira. https://github.com/vmnog/calendarcn
//
// tide's toolbar reads like Google Calendar's: Today and the arrows, then the range on screen; the view switch and the
// drafts waiting for a time on the right. The range opens a date picker and a segmented control switches views.

import { Calendar, type CalendarProps } from "@envoyos/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@envoyos/ui/popover"
import { parseISO } from "date-fns"
import { CalendarClockIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CircleHelpIcon } from "lucide-react"
import { useCallback } from "react"

import { buttonVariants } from "@envoyos/ui/button"
import { Kbd } from "@envoyos/ui/kbd"
import { cn } from "@envoyos/ui/lib/cn"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"
import type { CalendarView } from "./model.ts"

const VIEWS: ReadonlyArray<{ readonly view: CalendarView; readonly label: string }> = [
  { view: "week", label: "Week" },
  { view: "3day", label: "3 days" },
  { view: "day", label: "Day" },
  { view: "agenda", label: "List" }
]

/** The drafts toggle: how many wait, whether their panel is open, and the panel it opens. */
export interface TrayToggle {
  readonly count: number
  readonly open: boolean
  readonly controls: string
  readonly onToggle: () => void
}

export function CalendarHeader({
  title,
  date,
  timeZone,
  pickingDate,
  onPickingDate,
  onDate,
  onHelp,
  view,
  views,
  compact,
  tray,
  onView,
  onToday,
  onStep
}: {
  readonly title: string
  readonly date: string
  readonly timeZone: string | undefined
  readonly pickingDate: boolean
  readonly onPickingDate: (open: boolean) => void
  readonly onDate: (date: Date) => void
  readonly onHelp: () => void
  readonly view: CalendarView
  /** The views to switch between: none shows no switch. */
  readonly views: ReadonlyArray<CalendarView>
  /** A phone's toolbar: the drafts toggle shows only its icon and count. */
  readonly compact: boolean
  /** Hidden where the view has no tray (the list). */
  readonly tray: TrayToggle | null
  readonly onView: (view: CalendarView) => void
  readonly onToday: () => void
  readonly onStep: (direction: -1 | 1) => void
}) {
  const change = useCallback((next: string | null) => {
    const option = VIEWS.find((item) => item.view === next)
    if (option) onView(option.view)
  }, [onView])

  const pick = useCallback<NonNullable<CalendarProps["onValueChange"]>>((value) => {
    if (typeof value !== "string") return
    onDate(parseISO(value))
    onPickingDate(false)
  }, [onDate, onPickingDate])

  return (
    <header className="@container shrink-0 border-b border-divider">
      <div className="flex flex-col gap-2 px-2 py-2 @min-[800px]:h-16 @min-[800px]:flex-row @min-[800px]:items-center @min-[800px]:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <Tooltip>
            <TooltipTrigger className={buttonVariants({ variant: "outline", size: "sm" })} onClick={onToday}>
              Today
            </TooltipTrigger>
            <TooltipContent>
              Go to today <Kbd size="sm">T</Kbd>
            </TooltipContent>
          </Tooltip>
          <StepButton direction={-1} onStep={onStep} />
          <StepButton direction={1} onStep={onStep} />
          <h2 className="min-w-0">
            <Popover open={pickingDate} onOpenChange={onPickingDate}>
              <PopoverTrigger
                bare
                aria-label={`Jump to date, ${title}`}
                className="flex max-w-full items-center gap-1 rounded-lg px-1 py-1 text-[15px] leading-6 font-semibold tabular hover:bg-hover @lg:px-2 @lg:text-[18px]"
              >
                <span className="truncate" aria-live="polite">
                  <span className="@min-[425px]:hidden">{title.replaceAll(/, [0-9]{4}/g, "")}</span>
                  <span className="hidden @min-[425px]:inline">{title}</span>
                </span>
                <ChevronDownIcon className="size-4 shrink-0 text-fg-muted" />
              </PopoverTrigger>
              <PopoverContent aria-label="Jump to date" align="start" className="w-fit p-3">
                <Calendar bare value={date} onValueChange={pick} {...(timeZone ? { timeZone } : {})} />
              </PopoverContent>
            </Popover>
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1 @lg:gap-2">
          <SegmentedControl size="sm" aria-label="View" value={view} onValueChange={change}>
            {VIEWS.filter((option) => views.includes(option.view)).map((option) => (
              <SegmentedControlItem key={option.view} value={option.view}>{option.label}</SegmentedControlItem>
            ))}
          </SegmentedControl>
          <button
            type="button"
            onClick={onHelp}
            aria-label="Calendar guide and shortcuts"
            title="Calendar guide and shortcuts"
            className={buttonVariants({ variant: "ghost", size: "icon-sm", className: "ms-auto text-fg-muted" })}
          >
            <CircleHelpIcon aria-hidden="true" />
          </button>
          {tray === null ? null : <TrayButton tray={tray} compact={compact} />}
        </div>
      </div>
    </header>
  )
}

/** Opens and closes the drafts' panel; its count says how many wait. */
function TrayButton({ tray, compact }: { readonly tray: TrayToggle; readonly compact: boolean }) {
  const count = (
    <span
      className={cn(
        "min-w-5 rounded-full px-1.5 text-[12px] leading-5 font-semibold tabular",
        tray.count > 0 ? "bg-accent-solid text-white" : "bg-field text-fg-muted"
      )}
    >
      {tray.count}
    </span>
  )
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={`To schedule, ${tray.count}`}
        aria-expanded={tray.open}
        aria-controls={tray.controls}
        data-state={tray.open ? "open" : "closed"}
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: cn("shrink-0 gap-1.5 px-2 data-[state=open]:bg-hover", !compact && "ms-1")
        })}
        onClick={tray.onToggle}
      >
        <CalendarClockIcon aria-hidden="true" className="text-icon-strong" />
        {compact ? null : <span>To schedule</span>}
        {count}
      </TooltipTrigger>
      <TooltipContent>
        {tray.open ? "Hide the drafts" : "Drafts waiting for a time"} <Kbd size="sm">D</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

function StepButton(
  { direction, onStep }: { readonly direction: -1 | 1; readonly onStep: (direction: -1 | 1) => void }
) {
  const step = useCallback(() => onStep(direction), [direction, onStep])
  const label = direction === -1 ? "Previous" : "Next"
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        className={buttonVariants({ variant: "ghost", size: "icon-sm", className: "text-icon-strong" })}
        onClick={step}
      >
        {direction === -1 ? <ChevronLeftIcon aria-hidden="true" /> : <ChevronRightIcon aria-hidden="true" />}
      </TooltipTrigger>
      <TooltipContent>
        {label} <Kbd size="sm">{direction === -1 ? "K" : "J"}</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}
