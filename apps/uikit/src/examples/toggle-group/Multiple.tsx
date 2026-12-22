/**
 * Toggle group example: text styles and working days, each allowing several pressed at once.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { BoldIcon, ItalicIcon, UnderlineIcon } from "@envoyos/ui/icons"
import { ToggleGroup, ToggleGroupItem } from "@envoyos/ui/toggle-group"

const STYLES = ["bold", "italic"]

const DAYS = [
  { value: "mon", label: "Mon" },
  { value: "tue", label: "Tue" },
  { value: "wed", label: "Wed" },
  { value: "thu", label: "Thu" },
  { value: "fri", label: "Fri" }
] as const

const LIST = new Intl.ListFormat("en", { type: "conjunction" })

/**
 * Text styles and working days, each allowing several pressed at once.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Multiple() {
  const [days, setDays] = useState<Array<string>>(["mon", "wed", "fri"])

  const names = DAYS.filter((day) => days.includes(day.value)).map((day) => day.label)

  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <ToggleGroup multiple defaultValue={STYLES} aria-label="Text style">
        <ToggleGroupItem value="bold" aria-label="Bold">
          <BoldIcon aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="italic" aria-label="Italic">
          <ItalicIcon aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="underline" aria-label="Underline">
          <UnderlineIcon aria-hidden="true" />
        </ToggleGroupItem>
      </ToggleGroup>
      <div className="flex flex-col items-center gap-2">
        <ToggleGroup multiple variant="solid" value={days} onValueChange={setDays} aria-label="Working days">
          {DAYS.map((day) => (
            <ToggleGroupItem key={day.value} value={day.value}>
              {day.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="text-[13px] text-fg-muted" aria-live="polite">
          {names.length === 0 ? "Never repeats" : `Repeats every ${LIST.format(names)}`}
        </span>
      </div>
    </div>
  )
}
