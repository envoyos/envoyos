/**
 * Edit sRGB colors with a keyboard, a swatch or a slider.
 * @stability unstable
 * @since 0.0.1
 */
import {
  ColorPicker as ColorPickerRoot,
  ColorPickerChannelInput,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatches,
  ColorPickerSwatchItem
} from "@ui-sdk/react/color-picker"
import { useMemo } from "react"

import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx"

/**
 * A preset color and the name screen readers hear for it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ColorSwatch {
  /** Any CSS color. */
  readonly value: string
  readonly label: string
}

const PALETTE: ReadonlyArray<ColorSwatch> = [
  { value: "#ff7566", label: "Coral" },
  { value: "#ffa726", label: "Orange" },
  { value: "#ffd65c", label: "Yellow" },
  { value: "#77df8a", label: "Green" },
  { value: "#50d9e9", label: "Cyan" },
  { value: "#578bff", label: "Blue" },
  { value: "#a188ff", label: "Violet" },
  { value: "#eb79c7", label: "Pink" },
  { value: "#ffffff", label: "White" },
  { value: "#141621", label: "Black" }
]

const CHANNELS = [
  { channel: "red", label: "Red" },
  { channel: "green", label: "Green" },
  { channel: "blue", label: "Blue" }
] as const

/**
 * Props for `ColorPicker`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ColorPickerProps {
  /** Any CSS color, like `#fff`, `#3B82F6` or `oklch(0.62 0.19 259)`. */
  readonly value: string
  /** Runs with the new color as lowercase six-digit hex. */
  readonly onValueChange: (hex: string) => void
  readonly "aria-label": string
  /** The presets. Defaults to ten named colors. */
  readonly swatches?: ReadonlyArray<ColorSwatch>
  readonly className?: string
  readonly disabled?: boolean
}

/**
 * The trigger shows the current color. The hex field reads any CSS color on Enter or blur, and a preset shows as
 * chosen whatever case or notation the value uses.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ColorPicker(
  { value, onValueChange, "aria-label": label, swatches = PALETTE, className, disabled = false }: ColorPickerProps
) {
  const fill = useMemo(() => ({ backgroundColor: value }), [value])
  const labels = useUiLabels()

  return (
    <Popover>
      <PopoverTrigger
        bare
        aria-label={label}
        disabled={disabled}
        className={cn("size-6 shrink-0 rounded-md shadow-hairline", className)}
        style={fill}
      />
      <PopoverContent aria-label={label} className="w-64">
        <ColorPickerRoot
          aria-label={label}
          value={value}
          onValueChange={onValueChange}
          space="srgb"
          format="hex"
          disabled={disabled}
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium">
            <span className="truncate">{label}</span>
            <ColorPickerInput
              aria-label={labels.hexColor ?? "Hex color"}
              spellCheck={false}
              className="field-surface h-(--control-field) w-24 rounded-md bg-panel px-3 font-mono text-[13px] text-fg shadow-hairline outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--color-hairline),var(--shadow-focus)]"
            />
          </div>
          <ColorPickerSwatches aria-label={labels.colorPresets ?? "Presets"} className="grid grid-cols-5 gap-1.5">
            {swatches.map((swatch) => (
              <ColorPickerSwatchItem
                key={swatch.value}
                value={swatch.value}
                aria-label={swatch.label}
                className="h-6 rounded-md bg-(--color-picker-color) shadow-hairline outline-none focus-visible:shadow-focus data-selected:shadow-[inset_0_0_0_2px_var(--color-bg),0_0_0_1.5px_var(--color-ink)]"
              />
            ))}
          </ColorPickerSwatches>
          {CHANNELS.map(({ channel, label: name }) => (
            <div key={channel} className="grid grid-cols-[42px_1fr_36px] items-center gap-3 text-xs">
              {name}
              <ColorPickerSlider
                channel={channel}
                className="relative h-1.5 rounded-full [background:var(--color-slider-background)]"
              >
                <ColorPickerSliderThumb
                  channel={channel}
                  aria-label={name}
                  className="top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-(--shadow-knob) focus-ring"
                />
              </ColorPickerSlider>
              <ColorPickerChannelInput
                channel={channel}
                aria-label={name + " value"}
                className="w-full bg-transparent text-end text-fg-muted tabular-nums outline-none focus-visible:text-fg"
              />
            </div>
          ))}
        </ColorPickerRoot>
      </PopoverContent>
    </Popover>
  )
}
