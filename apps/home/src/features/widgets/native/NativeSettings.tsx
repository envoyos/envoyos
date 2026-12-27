/**
 * The settings of native widgets that have any, as rows for the Configure dialog and the gallery.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { NumberInput } from "@envoyos/ui/number-input"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"

import { clockOf } from "./Clock.tsx"
import { FeedSettings } from "./FeedSettings.tsx"
import type { NativeProps } from "./types.ts"

/** @internal */
export function NativeSettings(props: NativeProps) {
  const { kind, settings, save } = props
  const format = useFormat()
  const field = (id: string, title: string, min: number, max: number) => (
    <SettingsRow title={title}>
      <NumberInput
        className="w-28"
        aria-label={title}
        min={min}
        max={max}
        value={settings[id] ? Number(settings[id]) : null}
        onValueChange={(value) => save({ ...settings, [id]: value === null ? "" : String(value) })}
      />
    </SettingsRow>
  )

  switch (kind) {
    case "digital":
      return (
        <SettingsRow title="24-hour time">
          <Switch
            aria-label="24-hour time"
            checked={(clockOf(settings.format) ?? format.settings.hourCycle) === "h23"}
            onCheckedChange={(value) => save({ ...settings, format: value ? "24" : "12" })}
          />
        </SettingsRow>
      )
    case "focus":
      return (
        <>
          {field("minutes", "Focus minutes", 1, 180)}
          {field("rest", "Break minutes", 1, 60)}
        </>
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
