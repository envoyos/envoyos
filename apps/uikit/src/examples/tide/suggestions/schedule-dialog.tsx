import { useCallback, useMemo, useState } from "react"

import { format } from "date-fns"
import { CalendarClockIcon, HourglassIcon } from "lucide-react"

import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { Calendar, type CalendarProps } from "@envoyos/ui/calendar"
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { cn } from "@envoyos/ui/lib/cn"
import { Skeleton } from "@envoyos/ui/skeleton"
import { TimePicker } from "@envoyos/ui/time-picker"
import { fromWallClock, toWallClock } from "../calendar/time-zone.ts"
import { whenPhrase, whenWords } from "./schedule-words.ts"

/** A good time to post, and how active the account's audience is then (any scale; the busiest slot fills its bar). */
export interface ScheduleSlot {
  readonly at: Date
  readonly activity: number
}

/** A day and a time on the user's clock: `2026-12-14` and minutes after midnight, `null` until a time is picked. */
interface Choice {
  readonly day: string
  readonly minutes: number | null
}

const SAMPLE: ReadonlyArray<ScheduleSlot> = [
  { at: new Date(2026, 0, 1, 9), activity: 3 },
  { at: new Date(2026, 0, 1, 13), activity: 2 },
  { at: new Date(2026, 0, 1, 18), activity: 1 }
]

const dayOf = (wall: Date): string => format(wall, "yyyy-MM-dd")

const choiceOf = (at: Date, timeZone: string | undefined): Choice => {
  const wall = toWallClock(at, timeZone)
  return { day: dayOf(wall), minutes: wall.getHours() * 60 + wall.getMinutes() }
}

const instantOf = (day: string, minutes: number, timeZone: string | undefined): Date => {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number)
  return fromWallClock(new Date(year, month - 1, date, Math.floor(minutes / 60), minutes % 60), timeZone)
}

function SlotOption({
  slot,
  label,
  best,
  busiest,
  chosen,
  disabled,
  onChoose
}: {
  readonly slot: ScheduleSlot
  readonly label: string
  readonly best: boolean
  readonly busiest: number
  readonly chosen: boolean
  readonly disabled: boolean
  readonly onChoose: (at: Date) => void
}) {
  const choose = useCallback(() => onChoose(slot.at), [onChoose, slot.at])
  const share = busiest === 0 ? 0 : slot.activity / busiest
  const fill = useMemo(() => ({ width: `${Math.round(share * 100)}%` }), [share])
  return (
    <button
      type="button"
      aria-pressed={chosen}
      disabled={disabled}
      onClick={choose}
      aria-label={busiest === 0 ?
        label :
        `${label}${best ? ", best time" : ""}, audience ${Math.round(share * 100)}% as active as at the best`}
      className={cn(
        "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-start outline-none focus-ring",
        "transition-[background-color,box-shadow,scale] duration-150 ease-snappy active:scale-[.99] motion-reduce:transition-none",
        "disabled:pointer-events-none disabled:opacity-40",
        chosen ? "bg-accent-100 shadow-[inset_0_0_0_1.5px_var(--color-accent)]" : "hover:bg-hover"
      )}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2 text-[14px] leading-5 font-medium text-fg tabular">
        <span className="truncate">{label}</span>
        {best ? <Badge tone="live" size="sm">Best</Badge> : null}
      </span>
      {busiest === 0 ?
        null :
        (
          <span aria-hidden="true" className="relative h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-field-2">
            <span className="absolute inset-y-0 start-0 rounded-full bg-accent" style={fill} />
          </span>
        )}
    </button>
  )
}

function BestTimes({
  slots,
  chosen,
  today,
  timeZone,
  isOpen,
  onChoose
}: {
  readonly slots: ReadonlyArray<ScheduleSlot>
  readonly chosen: Date | null
  readonly today: Date
  readonly timeZone: string | undefined
  readonly isOpen: (at: Date) => boolean
  readonly onChoose: (at: Date) => void
}) {
  const busiest = Math.max(0, ...slots.map((slot) => slot.activity))
  const best = slots.reduce<ScheduleSlot | null>(
    (top, slot) => top === null || slot.activity > top.activity ? slot : top,
    null
  )
  // In the order they come, so the days read down the list; the busiest is marked.
  const ordered = [...slots].sort((a, b) => a.at.getTime() - b.at.getTime())
  return (
    <fieldset className="-mx-1.5 flex min-w-0 flex-col gap-0.5">
      <legend className="sr-only">Best times</legend>
      {ordered.map((slot) => (
        <SlotOption
          key={slot.at.getTime()}
          slot={slot}
          label={whenWords(toWallClock(slot.at, timeZone), today)}
          best={slot === best && busiest > 0}
          busiest={busiest}
          chosen={chosen?.getTime() === slot.at.getTime()}
          disabled={!isOpen(slot.at)}
          onChoose={onChoose}
        />
      ))}
    </fieldset>
  )
}

function SectionLabel({ children }: { readonly children: string }) {
  return <h3 className="pb-2 text-[13px] leading-[18px] font-semibold text-fg-muted">{children}</h3>
}

export interface ScheduleDialogProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** The next good times; `undefined` while they load. */
  readonly slots: ReadonlyArray<ScheduleSlot> | undefined
  /** The user's time zone, named in the dialog; the browser's without it. */
  readonly timeZone?: string
  /** Current expiry. Scheduling beyond it keeps the suggestion through the scheduled day. */
  readonly until?: Date | null
  /** When it is scheduled now, to move it or take it off the calendar. */
  readonly scheduledAt?: Date | null
  /** Schedules it at the time chosen. */
  readonly onSchedule: (at: Date) => unknown
  /** Takes a scheduled one off the calendar; offered only with `scheduledAt`. */
  readonly onUnschedule?: () => unknown
  /** How good a time is to post, 0 to 1, from the best times grid: a bar beside each quarter hour in the time list. */
  readonly shading?: (at: Date) => number
  /** "Schedule post", "Schedule reply". */
  readonly title?: string
}

/**
 * When to be reminded to post (or to write a reply): the best times, each with how good it is, or any day and quarter
 * hour from a calendar and a time list. Every time is on the user's clock; past times can't be chosen. A summary of the time chosen sits beside Schedule. With `shading`, each
 * quarter hour in the time list says how good it is. A dialog on desktop, a sheet on phones. With `scheduledAt` it
 * moves the reminder, and Unschedule takes it off the calendar.
 */
export function ScheduleDialog({ open, onOpenChange, ...props }: ScheduleDialogProps) {
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  // The content leaves the page while closed, so each opening starts afresh.
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(640px,calc(100%-2rem))]">
        <ScheduleBody {...props} onClose={close} />
      </DialogContent>
    </Dialog>
  )
}

function ScheduleBody({
  slots,
  timeZone,
  until = null,
  scheduledAt = null,
  onSchedule,
  onUnschedule,
  shading,
  title = "Schedule",
  onClose
}: Omit<ScheduleDialogProps, "open" | "onOpenChange"> & { readonly onClose: () => void }) {
  // When it opened: what "now" and "today" mean while it is open.
  const [opened] = useState(() => new Date())
  const [picked, setPicked] = useState<Choice | null>(null)

  const today = toWallClock(opened, timeZone)
  const isOpen = useCallback(
    (at: Date) => at.getTime() > opened.getTime(),
    [opened]
  )
  const shownSlots = useMemo(
    () => slots?.filter((slot) => slot.at.getTime() > opened.getTime()),
    [opened, slots]
  )
  const bestOpen = useMemo(
    () =>
      shownSlots?.reduce<ScheduleSlot | null>(
        (top, slot) => top === null || slot.activity > top.activity ? slot : top,
        null
      ) ?? null,
    [shownSlots]
  )

  // What is chosen: the time picked here, else the time it is scheduled at, else the best time still open.
  const fallback = scheduledAt ?? bestOpen?.at ?? null
  const choice = picked ?? (fallback === null ? null : choiceOf(fallback, timeZone))
  const chosen = choice === null || choice.minutes === null ? null : instantOf(choice.day, choice.minutes, timeZone)
  const ready = chosen !== null && isOpen(chosen)
  const day = choice?.day ?? dayOf(today)

  const pick = useCallback((next: Choice) => setPicked(next), [])
  const chooseSlot = useCallback((at: Date) => pick(choiceOf(at, timeZone)), [pick, timeZone])
  const chooseDay = useCallback<NonNullable<CalendarProps["onValueChange"]>>((value) => {
    if (typeof value !== "string") return
    // The time stays when it is still open on the new day; otherwise the day waits for a time.
    const minutes = choice?.minutes ?? null
    const keeps = minutes !== null && isOpen(instantOf(value, minutes, timeZone))
    pick({ day: value, minutes: keeps ? minutes : null })
  }, [choice?.minutes, isOpen, pick, timeZone])
  const chooseTime = useCallback((minutes: number) => pick({ day, minutes }), [day, pick])
  const shadeOf = useMemo(
    () => shading === undefined ? undefined : (minutes: number) => shading(instantOf(day, minutes, timeZone)),
    [day, shading, timeZone]
  )
  const timeClosed = useCallback(
    (minutes: number) => !isOpen(instantOf(day, minutes, timeZone)),
    [day, isOpen, timeZone]
  )

  const confirm = useCallback(() => {
    if (chosen === null || !isOpen(chosen)) return
    onClose()
    onSchedule(chosen)
  }, [chosen, isOpen, onClose, onSchedule])
  const unschedule = useCallback(() => {
    onClose()
    onUnschedule?.()
  }, [onClose, onUnschedule])

  const renderSlots = useCallback(
    (loaded: ReadonlyArray<ScheduleSlot>) => (
      <BestTimes
        slots={loaded}
        chosen={ready ? chosen : null}
        today={today}
        timeZone={timeZone}
        isOpen={isOpen}
        onChoose={chooseSlot}
      />
    ),
    [chooseSlot, chosen, isOpen, ready, timeZone, today]
  )

  return (
    <>
      <DialogHeader className="items-start px-6 pt-6 pb-4 text-start">
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4">
        <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_auto]">
          <section className="flex min-w-0 flex-col">
            <SectionLabel>Best times</SectionLabel>
            {shownSlots !== undefined && shownSlots.length === 0 ?
              <p className="text-[14px] leading-5 text-fg-muted">No good times in the next few days.</p> :
              <Skeleton data={shownSlots} sample={SAMPLE} label="Loading the best times">{renderSlots}</Skeleton>}
          </section>

          <section className="flex flex-col max-sm:items-stretch">
            <SectionLabel>Pick a day and time</SectionLabel>
            <Calendar
              bare
              value={day}
              onValueChange={chooseDay}
              min={dayOf(today)}
              {...(timeZone === undefined ? {} : { timeZone })}
              className="-mx-1 self-center"
            />
            <TimePicker
              value={choice?.minutes ?? null}
              onValueChange={chooseTime}
              isDisabled={timeClosed}
              {...(shadeOf === undefined ? {} : { shading: shadeOf })}
              placeholder="Pick a time"
              aria-label="Time"
              className="mt-3 w-full"
            />
          </section>
        </div>

        {until === null || chosen === null || chosen < until ?
          null :
          (
            <p className="mt-4 flex items-start gap-2 text-[13px] leading-[18px] text-fg-muted">
              <HourglassIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
              This extends the suggestion past its original expiry {whenPhrase(toWallClock(until, timeZone), today)}.
            </p>
          )}
      </div>

      <div className="flex shrink-0 flex-col gap-3 border-t border-hairline px-6 pt-4 pb-6 sm:flex-row sm:items-center">
        <p
          aria-live="polite"
          className="flex min-w-0 flex-1 items-center gap-2 text-[14px] leading-5 text-fg-muted"
        >
          <CalendarClockIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
          {ready ?
            (
              <span className="truncate font-semibold text-fg tabular">
                {whenWords(toWallClock(chosen, timeZone), today)}
              </span>
            ) :
            <span className="truncate">Pick a time</span>}
        </p>
        <div className="flex gap-2 max-sm:*:flex-1">
          {scheduledAt === null || onUnschedule === undefined ?
            null :
            (
              <Button variant="ghost" size="md" onClick={unschedule}>
                Unschedule
              </Button>
            )}
          <DialogClose size="md" block={false}>Cancel</DialogClose>
          <Button variant="primary" size="md" disabled={!ready} onClick={confirm}>
            {scheduledAt === null ? "Schedule" : "Move"}
          </Button>
        </div>
      </div>
    </>
  )
}
