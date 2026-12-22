/**
 * Color picker example: a label color chosen from the team's own presets.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { ColorPicker, type ColorSwatch } from "@envoyos/ui/color-picker"

const BRAND: ReadonlyArray<ColorSwatch> = [
  { value: "#0f766e", label: "Teal" },
  { value: "#1d4ed8", label: "Royal blue" },
  { value: "#7c3aed", label: "Purple" },
  { value: "#be123c", label: "Crimson" },
  { value: "#ca8a04", label: "Mustard" }
]

/**
 * A label color chosen from the team's own presets.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function CustomSwatches() {
  const [color, setColor] = useState("#1d4ed8")

  const name = BRAND.find((swatch) => swatch.value === color)?.label ?? color

  return (
    <div className="flex items-center gap-3 text-sm">
      <ColorPicker aria-label="Label color" value={color} onValueChange={setColor} swatches={BRAND} />
      <span className="text-fg-muted">{name}</span>
    </div>
  )
}
