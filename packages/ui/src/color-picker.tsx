/**
 * Edit six-digit sRGB colors with a keyboard, a swatch or a slider.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "./button.tsx"
import { Input } from "./input.tsx"
import { cn } from "./lib/cn.ts"
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx"
import { Slider } from "./slider.tsx"

const channels = ["Red", "Green", "Blue"]
const palette = [
  "#ff7566",
  "#ffa726",
  "#ffd65c",
  "#77df8a",
  "#50d9e9",
  "#578bff",
  "#a188ff",
  "#eb79c7",
  "#ffffff",
  "#141621"
]

interface Props {
  value: string
  onValueChange: (hex: string) => void
  "aria-label": string
  className?: string
  disabled?: boolean
}

/**
 * The trigger reflects the current color. Incomplete hexadecimal edits stay local until valid.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function ColorPicker({ value, onValueChange, "aria-label": label, className, disabled }: Props) {
  const [draft, set] = useState<string>()
  const rgb = channels.map((_, index) => parseInt(value.slice(index * 2 + 1, index * 2 + 3), 16))

  return (
    <Popover>
      <PopoverTrigger
        bare
        aria-label={label}
        disabled={!!disabled}
        className={cn("size-6 shrink-0 rounded-md shadow-hairline", className)}
        style={{ backgroundColor: value }}
      />
      <PopoverContent aria-label={label} className="w-64 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs font-medium">
          <span className="truncate">{label}</span>
          <Input
            aria-label="Hex color"
            className="w-24 font-mono"
            value={draft ?? value}
            maxLength={7}
            spellCheck={false}
            onBlur={() => set(undefined)}
            onChange={(event) => {
              const next = event.currentTarget.value
              set(next)
              if (/^#?[a-f0-9]{6}$/i.test(next)) onValueChange("#" + next.replace("#", ""))
            }}
          />
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {palette.map((color) => (
            <Button
              key={color}
              variant="unstyled"
              size="custom"
              className="h-6 rounded-md shadow-hairline"
              style={{ backgroundColor: color }}
              aria-label={color}
              aria-pressed={color === value}
              onClick={() => onValueChange(color)}
            />
          ))}
        </div>
        {channels.map((channel, index) => (
          <div className="grid grid-cols-[42px_1fr_24px] items-center gap-3 text-xs" key={channel}>
            {channel}
            <Slider
              thumbLabels={[channel]}
              min={0}
              max={255}
              step={1}
              value={rgb[index]!}
              onValueChange={(next) =>
                onValueChange("#" + rgb.with(index, Number(next)).map((n) => n.toString(16).padStart(2, "0")).join(""))}
            />
            <span className="text-right tabular-nums text-fg-muted">{rgb[index]}</span>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  )
}
