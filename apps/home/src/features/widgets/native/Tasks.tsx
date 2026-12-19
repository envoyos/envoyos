/**
 * Focus and planning cards. Only explicit edits and timer transitions write preferences.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@envoyos/ui/date-picker"
import { IconButton } from "@envoyos/ui/icon-button"
import { CheckIcon, PauseIcon, PlayIcon, PlusIcon, RotateCcwIcon, XIcon } from "@envoyos/ui/icons"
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
    <div className="flex size-full flex-col justify-center gap-2">
      <div className="flex items-center justify-between gap-1 text-xs">
        <span>{left === 0 ? "Time’s up" : rest ? "Break" : "Focus"}</span>
        <IconButton
          className="text-current"
          aria-label="Reset timer"
          onClick={() => save({ ...settings, end: "", left: "" })}
        >
          <RotateCcwIcon size={14} />
        </IconButton>
      </div>
      <div className="flex items-center justify-between gap-1">
        <time className="text-[clamp(18px,15cqw,36px)] leading-none tracking-tighter tabular-nums">
          {digits(left / 60)}:{digits(left % 60)}
        </time>
        <Button
          size={left ? "icon" : "sm"}
          variant="primary"
          shape="pill"
          aria-label={!left ? next : end ? "Pause timer" : "Start timer"}
          onClick={change}
        >
          {!left ? next : end ? <PauseIcon /> : <PlayIcon />}
        </Button>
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
const samples: Record<string, Array<string>> = {
  checklist: ["Water the herbs", "Pick up film", "Return books"],
  habits: ["Read", "Cycle"],
  agenda: ["Team sync", "Coffee with Ro"],
  capture: ["Photo walk by the sea", "Try a new tea"]
}

/** @internal */
export function Organizer({ kind, settings, save, active, sample }: NativeProps) {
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

  return (
    <div className="flex h-full flex-col gap-2 overflow-auto text-xs">
      <div className="flex justify-between gap-1 font-medium">
        <span>{titles[kind]}</span>
        <span className="opacity-65">{rows.length}/8</span>
      </div>
      {rows.length < 8 && (
        <div className="grid gap-1.5">
          {agenda && (
            <div className="flex flex-wrap items-center gap-1">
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
          <div className="flex min-w-0 items-center gap-1">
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
      <div className="min-h-0 shrink-0">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-2 border-b border-current/10 py-1 last:border-0">
            {kind === "checklist" && (
              <Checkbox
                aria-label={row.name}
                checked={row.done}
                onCheckedChange={(done) => commit(rows.with(i, { ...row, done: done === true }))}
              />
            )}
            <div className="min-w-0 flex-1">
              {agenda && (
                <div className="text-[11px] font-medium opacity-70">
                  {new Date(row.date).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit"
                  })}
                </div>
              )}
              <p className={"break-words " + (row.done && kind === "checklist" ? "line-through opacity-55" : "")}>
                {row.name}
              </p>
              {habits && (
                <div className="mt-1 flex max-w-60 gap-0.5">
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
                        className="aspect-square min-w-0 flex-1 rounded-full p-0 text-[10px]"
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
              className="shrink-0 text-current opacity-65"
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
}
