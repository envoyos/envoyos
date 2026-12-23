/**
 * The settings of native widgets that have any, for the Configure dialog and the gallery.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

import { clockOf } from "./Almanac.tsx"
import { FeedSettings } from "./Feed.tsx"
import type { NativeProps } from "./types.ts"

/** @internal */
export function NativeSettings(props: NativeProps) {
  const { kind, settings, save } = props
  const format = useFormat()
  const field = (id: string, title: string, min: number, max: number) => (
    <Label className="grid gap-1">
      {title}
      <Input
        type="number"
        min={min}
        max={max}
        step="any"
        value={settings[id] ?? ""}
        onChange={(e) => save({ ...settings, [id]: e.target.value })}
      />
    </Label>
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
