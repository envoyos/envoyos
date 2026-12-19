/**
 * Focus and planning cards. Only explicit edits and timer transitions write preferences.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@envoyos/ui/date-picker"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  CalendarIcon,
  CheckIcon,
  ComposeIcon,
  HeartIcon,
  ListIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  TimerIcon,
  XIcon
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Progress } from "@envoyos/ui/progress"
import { TimePicker } from "@envoyos/ui/time-picker"
import { Schema } from "effect"
import { useState } from "react"

import { bounded, type NativeProps, useClock } from "./types.ts"

/** @internal */
export function Focus({ settings, save, active, sample }: NativeProps) {
  const rest = settings.phase === "rest"
  const total = Math.round(60 * (rest ? bounded(settings.rest, 1, 60, 5) : bounded(settings.minutes, 1, 180, 25)))
  const end = Number(settings.end) || 0
  const now = useClock(Boolean(end) && active && !sample, 1000, end)
  const left = end
    ? Math.max(0, Math.min(total, Math.ceil((end - now.getTime()) / 1000)))
    : bounded(settings.left, 0, total, total)
  const digits = (value: number) => String(Math.floor(value)).padStart(2, "0")
  const next = rest ? "Focus" : "Break"

  function change() {
    if (left === 0) save({ ...settings, phase: rest ? "focus" : "rest", left: "", end: "" })
    else if (end) save({ ...settings, end: "", left: String(left) })
    else save({ ...settings, end: String(Date.now() + left * 1000) })
  }

  return (
    <div className="flex min-h-full flex-col justify-center gap-2">
      <div className="flex items-center justify-between gap-1 text-xs">
        <span className="flex items-center gap-1.5 font-medium" role="status">
          <TimerIcon size={16} className={rest ? "text-teal-500" : "text-orange-500"} />
          {left === 0 ? "Time’s up" : rest ? "Break" : "Focus"}
          {!end && left > 0 && left < total && <span className="opacity-75">Paused</span>}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <time className="mr-auto text-[clamp(26px,16cqw,52px)] font-medium leading-none tracking-tighter tabular-nums">
          {digits(left / 60)}:{digits(left % 60)}
        </time>
        <span className="flex items-center gap-1">
          <IconButton
            className="text-current"
            aria-label="Reset timer"
            onClick={() => save({ ...settings, end: "", left: "" })}
          >
            <RotateCcwIcon size={14} />
          </IconButton>

          <Button
            size={left ? "icon" : "sm"}
            variant="primary"
            shape="pill"
            aria-label={!left ? next : end ? "Pause timer" : "Start timer"}
            onClick={change}
          >
            {!left ? next : end ? <PauseIcon /> : <PlayIcon className="translate-x-px fill-current" />}
          </Button>
        </span>
      </div>
      <Progress size="sm" value={100 * (1 - left / total)} aria-label="Time elapsed" />
    </div>
  )
}

const records = Schema.Array(Schema.Struct({
  name: Schema.String.check(Schema.isMaxLength(64)),
  date: Schema.String,
  days: Schema.Array(Schema.String),
  done: Schema.Boolean
})).check(Schema.isMaxLength(8))
const parse = Schema.decodeUnknownOption(Schema.fromJsonString(records))

function day(now: Date, delta = 0) {
  const date = new Date(now)
  date.setDate(now.getDate() + delta)

  return date.toLocaleDateString("sv-SE")
}

const titles: Record<string, string> = {
  checklist: "Checklist",
  habits: "Habits",
  agenda: "Agenda",
  capture: "Quick capture"
}
const empty = {
  checklist: "What’s first on your list?",
  habits: "Add a habit to track it this week.",
  agenda: "No events scheduled.",
  capture: "Save an idea for later."
}
const markers = { checklist: ListIcon, habits: HeartIcon, agenda: CalendarIcon, capture: ComposeIcon }
const samples: Record<string, Array<string>> = {
  checklist: ["Water the herbs", "Pick up film", "Return books"],
  habits: ["Read", "Cycle"],
  agenda: ["Team sync", "Coffee with Ro"],
  capture: ["Photo walk by the sea", "Try a new tea"]
}

/** @internal */
export function Organizer({ kind, settings, save, active, sample, size }: NativeProps) {
  const now = useClock(active && !sample && (kind === "habits" || kind === "agenda"))
  const today = day(now)
  const [date, setDate] = useState(today)
  const [time, setTime] = useState(540)
  const [text, write] = useState("")
  const parsed = parse(settings.entries ?? "[]")
  const rows = sample
    ? samples[kind].map((name, i) => ({
      name,
      date: today + "T" + (i ? "14:30" : "10:00"),
      days: [today, day(now, -2 - i), day(now, -1 - i)],
      done: i === 0
    }))
    : parsed._tag === "Some"
    ? parsed.value
    : []
  const Marker = markers[kind as keyof typeof markers]
  const habits = kind === "habits"
  const agenda = kind === "agenda"
  const commit = (entries: typeof records.Type) => save({ ...settings, entries: JSON.stringify(entries) })
  const dates = Array.from({ length: 7 }, (_, i) => day(now, i - 6))

  function add() {
    if (!text.trim() || rows.length >= 8 || agenda && !date) return
    const local = date + "T" + String(Math.floor(time / 60)).padStart(2, "0") + ":" + String(time % 60).padStart(2, "0")
    const entries = [...rows, { name: text.trim(), date: agenda ? local : today, done: false, days: [] }]
    if (agenda) entries.sort((a, b) => a.date.localeCompare(b.date))

    commit(entries)
    write("")
  }

  const compact = size.endsWith("x1") || size.startsWith("1x")
  const editor = (
    <div className="flex h-full flex-col gap-2 overflow-y-auto overscroll-contain p-1 text-xs [scrollbar-width:thin]">
      <div className="flex flex-wrap items-center gap-1.5 pr-3 font-medium">
        <Marker
          size={15}
          className={agenda
            ? "text-red-500"
            : habits
            ? "text-emerald-500"
            : kind === "capture"
            ? "text-orange-500"
            : "text-accent"}
        />
        <span className="text-[13px]">{compact ? "Entries" : titles[kind]}</span>
        <span className="ml-auto text-[11px] tabular-nums opacity-75">{rows.length}/8</span>
      </div>
      {rows.length < 8 && (
        <div className="grid shrink-0 gap-1.5">
          {agenda && (
            <div className="grid min-w-0 grid-cols-1 gap-1.5 @min-[310px]:grid-cols-2">
              <DatePicker
                value={date || null}
                onValueChange={(value) => setDate(typeof value === "string" ? value : "")}
              >
                <DatePickerInput aria-label="Event date" placeholder="Date" />
                <DatePickerTrigger />
                <DatePickerContent />
              </DatePicker>
              <TimePicker aria-label="Event time" value={time} onValueChange={setTime} />
            </div>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Input
              className="min-w-0 flex-1"
              aria-label={"New entry for " + titles[kind]}
              maxLength={64}
              placeholder={habits
                ? "New habit"
                : agenda
                ? "Event title"
                : kind === "capture"
                ? "Write a thought"
                : "New task"}
              value={text}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  add()
                }
              }}
            />
            <IconButton
              className="shrink-0 text-current"
              variant="raised"
              aria-label={"Add to " + titles[kind]}
              onClick={add}
              disabled={!text.trim() || agenda && !date}
            >
              <PlusIcon size={15} />
            </IconButton>
          </div>
        </div>
      )}
      {!rows.length && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-3 text-center">
          <Marker className="opacity-45" size={26} />
          <p className="text-pretty opacity-80">{empty[kind as keyof typeof empty]}</p>
        </div>
      )}
      <div className="min-h-0 shrink-0">
        {rows.map((row, i) => (
          <div
            key={i}
            className="group/entry flex items-center gap-2 rounded-lg px-1 py-1.5 transition-colors hover:bg-current/5 focus-within:bg-current/5"
          >
            {kind === "checklist" && (
              <Checkbox
                aria-label={row.name}
                checked={row.done}
                onCheckedChange={(done) => commit(rows.with(i, { ...row, done: done === true }))}
              />
            )}
            <div className="min-w-0 flex-1">
              {agenda && (
                <div className="mb-0.5 text-[11px] font-medium text-accent tabular-nums">
                  {new Date(row.date).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit"
                  })}
                </div>
              )}
              <p
                className={"break-words transition-opacity " +
                  (row.done && kind === "checklist" ? "line-through opacity-55" : "")}
              >
                {row.name}
              </p>
              {habits && (
                <div className="mt-1.5 grid max-w-60 grid-cols-[repeat(auto-fit,minmax(24px,1fr))] gap-1 @min-[240px]:grid-cols-7">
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
                        {checked
                          ? <CheckIcon size={12} />
                          : new Date(key + "T12:00").toLocaleDateString(undefined, { weekday: "narrow" })}
                      </Button>
                    )
                  })}
                </div>
              )}
            </div>
            <IconButton
              className="shrink-0 text-current transition-opacity hover:bg-danger/10 hover:text-danger [@media(hover:hover)]:opacity-0 group-hover/entry:opacity-100 group-focus-within/entry:opacity-100"
              aria-label={"Remove " + row.name}
              onClick={() => commit(rows.filter((_, n) => n !== i))}
            >
              <XIcon size={13} />
            </IconButton>
          </div>
        ))}
      </div>
    </div>
  )

  if (!compact) return editor

  const first = rows.find((row) => kind !== "checklist" || !row.done)

  return (
    <Dialog>
      <DialogTrigger
        variant="unstyled"
        size="custom"
        className="flex min-h-full w-full flex-col items-start gap-1 rounded-lg text-left text-xs whitespace-normal hover:text-accent"
        aria-label={"Open " + titles[kind]}
      >
        <Marker className="text-accent" size={18} />
        <span className="font-semibold">{titles[kind]}</span>
        <span className="line-clamp-2 w-full break-words opacity-80">
          {first?.name ?? (rows.length ? "All done" : empty[kind as keyof typeof empty])}
        </span>
      </DialogTrigger>
      <DialogContent className="max-w-[410px]">
        <DialogHeader>
          <DialogTitle>{titles[kind]}</DialogTitle>
        </DialogHeader>
        <DialogBody className="@container">{editor}</DialogBody>
      </DialogContent>
    </Dialog>
  )
}
