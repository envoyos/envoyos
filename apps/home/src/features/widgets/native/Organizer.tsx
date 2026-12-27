/**
 * The owner's lists: tasks, habits, events and notes to self. Only explicit edits write preferences.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@envoyos/ui/date-picker"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  CalendarIcon,
  CheckIcon,
  CircleCheckIcon,
  CircleIcon,
  ComposeIcon,
  HeartIcon,
  ListIcon,
  PlusIcon,
  XIcon
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { TimePicker } from "@envoyos/ui/time-picker"
import { Schema } from "effect"
import { useState } from "react"

import { column, Figure, WidgetHead, WidgetRow } from "../components/WidgetParts.tsx"
import { type NativeProps, useClock } from "./types.ts"

const records = Schema.Array(Schema.Struct({
  name: Schema.String.check(Schema.isMaxLength(64)),
  date: Schema.String,
  days: Schema.Array(Schema.String),
  done: Schema.Boolean
})).check(Schema.isMaxLength(8))
const parse = Schema.decodeUnknownOption(Schema.fromJsonString(records))

function day(format: Format, now: Date, delta = 0) {
  const date = new Date(now)
  date.setDate(now.getDate() + delta)

  return format.dayKey(date)
}

const kinds = {
  checklist: {
    title: "Checklist",
    entry: "New task",
    empty: "What’s first on your list?",
    icon: ListIcon,
    tone: "text-accent"
  },
  habits: {
    title: "Habits",
    entry: "New habit",
    empty: "Add a habit to track it this week.",
    icon: HeartIcon,
    tone: "text-emerald-500"
  },
  agenda: {
    title: "Agenda",
    entry: "New event",
    empty: "Nothing planned.",
    icon: CalendarIcon,
    tone: "text-red-500"
  },
  capture: {
    title: "Capture",
    entry: "Write a thought",
    empty: "Save an idea for later.",
    icon: ComposeIcon,
    tone: "text-orange-500"
  }
}

const samples: Record<string, Array<string>> = {
  checklist: ["Water the herbs", "Pick up film", "Return books"],
  habits: ["Read", "Cycle"],
  agenda: ["Team sync", "Coffee with Ro"],
  capture: ["Photo walk by the sea", "Try a new tea"]
}

/** @internal */
export function Organizer({ kind: name, settings, save, active, sample, size }: NativeProps) {
  const kind = name as keyof typeof kinds
  const { title, entry, empty, icon, tone } = kinds[kind]
  const habits = kind === "habits"
  const agenda = kind === "agenda"
  const checklist = kind === "checklist"
  const now = useClock(active && !sample && (habits || agenda))
  const format = useFormat()
  const today = day(format, now)
  const [date, setDate] = useState(today)
  const [time, setTime] = useState(540)
  const [text, write] = useState("")
  const parsed = parse(settings.entries ?? "[]")
  const rows = sample
    ? samples[kind].map((name, i) => ({
      name,
      date: today + "T" + (i ? "14:30" : "10:00"),
      days: [today, day(format, now, -2 - i), day(format, now, -1 - i)],
      done: i === 0
    }))
    : parsed._tag === "Some"
    ? parsed.value
    : []
  const commit = (entries: typeof records.Type) => save({ ...settings, entries: JSON.stringify(entries) })
  const dates = Array.from({ length: 7 }, (_, i) => day(format, now, i - 6))

  function add() {
    if (!text.trim() || rows.length >= 8 || agenda && !date) return
    const local = date + "T" + String(Math.floor(time / 60)).padStart(2, "0") + ":" + String(time % 60).padStart(2, "0")
    const entries = [...rows, { name: text.trim(), date: agenda ? local : today, done: false, days: [] }]
    if (agenda) entries.sort((a, b) => a.date.localeCompare(b.date))

    commit(entries)
    write("")
  }

  function week(row: typeof rows[number], i: number) {
    return (
      <div className="mt-1.5 grid max-w-60 grid-cols-7 gap-1">
        {dates.map((key) => {
          const checked = row.days.includes(key)
          const filtered = row.days.filter((d) => dates.includes(d) && d !== key)

          return (
            <Button
              key={key}
              size="custom"
              variant={checked ? "primary" : "soft"}
              aria-label={row.name + " " + key}
              aria-pressed={checked}
              className="aspect-square min-w-0 rounded-full p-0 text-[11px] hover:ring-1 hover:ring-accent-solid/60 pointer-coarse:before:inset-0"
              onClick={() => commit(rows.with(i, { ...row, days: checked ? filtered : [...filtered, key] }))}
            >
              {checked ? <CheckIcon size={12} /> : format.weekday(new Date(key + "T12:00"), "narrow")}
            </Button>
          )
        })}
      </div>
    )
  }

  const list = rows.length ?
    (
      <div className="-mx-1.5 min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
        {rows.map((row, i) => (
          <div
            key={i}
            className="group/entry flex min-h-8 items-center gap-2 rounded-lg px-1.5 py-1 transition-colors focus-within:bg-current/5 hover:bg-current/5"
          >
            {checklist && (
              <Checkbox
                aria-label={row.name}
                checked={row.done}
                onCheckedChange={(done) => commit(rows.with(i, { ...row, done: done === true }))}
              />
            )}
            <div className="min-w-0 flex-1">
              <p
                className={"text-[13px] leading-5 break-words transition-opacity " +
                  (row.done && checklist ? "line-through opacity-55" : "")}
              >
                {row.name}
              </p>
              {agenda && (
                <p className="text-[11px] leading-4 opacity-75 tabular-nums">
                  {format.dateTime(Date.parse(row.date))}
                </p>
              )}
              {habits && week(row, i)}
            </div>
            <IconButton
              className="shrink-0 self-start text-current transition-opacity hover:bg-danger/10 hover:text-danger [@media(hover:hover)]:opacity-0 group-hover/entry:opacity-100 group-focus-within/entry:opacity-100"
              aria-label={"Remove " + row.name}
              onClick={() => commit(rows.filter((_, n) => n !== i))}
            >
              <XIcon size={13} />
            </IconButton>
          </div>
        ))}
      </div>
    ) :
    <p className="flex-1 text-[13px] text-pretty opacity-75">{empty}</p>

  const form = rows.length < 8 && (
    <div className="grid shrink-0 gap-1.5">
      {/* An event needs its day and time only once it has a name. */}
      {agenda && text && (
        <div className="grid min-w-0 grid-cols-1 gap-1.5 @min-[310px]:grid-cols-2">
          <DatePicker value={date || null} onValueChange={(value) => setDate(typeof value === "string" ? value : "")}>
            <DatePickerInput aria-label="Event date" placeholder="Date" />
            <DatePickerTrigger />
            <DatePickerContent />
          </DatePicker>
          <TimePicker aria-label="Event time" value={time} onValueChange={setTime} />
        </div>
      )}
      <div className="flex min-w-0 items-center gap-1.5">
        <Input
          className="min-w-0 flex-1"
          aria-label={"New entry for " + title}
          maxLength={64}
          placeholder={entry}
          value={text}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault()
              add()
            }
          }}
        />
        {text && (
          <IconButton
            className="shrink-0 text-current"
            variant="raised"
            aria-label={"Add to " + title}
            onClick={add}
            disabled={!text.trim() || agenda && !date}
          >
            <PlusIcon size={15} />
          </IconButton>
        )}
      </div>
    </div>
  )

  if (!size.endsWith("x1") && !size.startsWith("1x")) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        <WidgetHead icon={icon} tone={tone} title={title} />
        {list}
        {form}
      </div>
    )
  }

  const open = checklist ? rows.filter((row) => !row.done) : rows
  const count = habits ? rows.filter((row) => row.days.includes(today)).length : open.length

  return (
    <Dialog>
      <DialogTrigger
        variant="unstyled"
        size="custom"
        className={column + " items-stretch whitespace-normal"}
        aria-label={"Open " + title}
      >
        <WidgetHead icon={icon} tone={tone} title={title} />
        {!open.length ?
          (
            <span className="line-clamp-3 text-xs leading-4 opacity-75 wide:text-[13px]">
              {rows.length ? "All done" : empty}
            </span>
          ) :
          (
            <>
              <span className="wide:hidden">
                <Figure
                  value={count}
                  unit={habits ? "of " + rows.length : checklist ? "to do" : agenda ? "planned" : "saved"}
                />
              </span>
              <span className="grid grid-cols-1 narrow:hidden">
                {open.slice(0, 3).map((row, i) => (
                  <WidgetRow
                    key={i}
                    name={row.name}
                    mark={checklist
                      ? <CircleIcon size={13} className="shrink-0 opacity-50" />
                      : habits
                      ? row.days.includes(today)
                        ? <CircleCheckIcon size={14} className="shrink-0 text-emerald-500" />
                        : <CircleIcon size={14} className="shrink-0 opacity-50" />
                      : undefined}
                    value={agenda
                      ? format.when(Date.parse(row.date), now)
                      : habits
                      ? row.days.filter((key) => dates.includes(key)).length + " of 7"
                      : undefined}
                  />
                ))}
              </span>
            </>
          )}
      </DialogTrigger>
      <DialogContent className="max-w-[410px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody className="@container flex min-h-40 flex-col gap-3">
          {list}
          {form}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
