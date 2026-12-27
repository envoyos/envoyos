/**
 * The settings of native widgets that have any, for the Configure dialog and the gallery.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Label } from "@envoyos/ui/label"
import { NumberInput } from "@envoyos/ui/number-input"
import { Switch } from "@envoyos/ui/switch"

import { clockOf } from "./Almanac.tsx"
import { FeedSettings } from "./Feed.tsx"
import type { NativeProps } from "./types.ts"

/** @internal */
export function NativeSettings(props: NativeProps) {
  const { kind, settings, save } = props
  const format = useFormat()
  const field = (id: string, title: string, min: number, max: number) => (
    <div className="grid gap-1">
      <span aria-hidden="true">{title}</span>
      <NumberInput
        aria-label={title}
        min={min}
        max={max}
        value={settings[id] ? Number(settings[id]) : null}
        onValueChange={(value) => save({ ...settings, [id]: value === null ? "" : String(value) })}
      />
    </div>
  )

  switch (kind) {
    case "digital":
      return (
        <Label className="flex justify-between">
          24-hour time<Switch
            checked={(clockOf(settings.format) ?? format.settings.hourCycle) === "h23"}
            onCheckedChange={(value) => save({ ...settings, format: value ? "24" : "12" })}
          />
        </Label>
      )
    case "focus":
      return (
        <div className="grid grid-cols-2 gap-3">
          {field("minutes", "Focus minutes", 1, 180)}
          {field("rest", "Break minutes", 1, 60)}
        </div>
      )
    case "photos":
      return field("interval", "Seconds per photo", 3, 3600)
    case "sun":
    case "weather":
    case "github":
    case "deployments":
      return <FeedSettings {...props} />
    default:
      return null
  }
}
