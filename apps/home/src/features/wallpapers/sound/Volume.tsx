/**
 * Sound permission and levels last only for the current Home tab.
 * @stability unstable
 * @since 0.0.1
 */
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"

import type { Preferences } from "../model/catalog.ts"

/** @internal */
export function Level({ label, value, change }: {
  label: string
  value: number
  change: (value: number) => void
}) {
  const percent = Math.round(100 * value)

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate">{label}</span>
        <span className="tabular-nums text-fg-muted">{percent}%</span>
      </div>
      <Slider thumbLabels={[label]} max={100} value={percent} onValueChange={(next) => change(Number(next) / 100)} />
    </div>
  )
}

/**
 * The rows that turn wallpaper sound on and set its volume, inside a `SettingsList`.
 * @internal
 */
export function VolumeRows({ prefs: p }: { prefs: Preferences }) {
  const { sound } = p

  return (
    <>
      <SettingsRow title="Wallpaper sound" hint={sound.enabled ? "Plays until you reload this tab." : undefined}>
        <Switch aria-label="Wallpaper sound" checked={sound.enabled} onCheckedChange={sound.enable} />
      </SettingsRow>
      {sound.enabled && (
        <SettingsRow title="Volume" hint={sound.error && <span role="alert">{sound.error}</span>}>
          <Slider
            className="w-52"
            thumbLabels={["Master volume"]}
            max={100}
            value={Math.round(100 * sound.volume)}
            onValueChange={(next) => sound.change(Number(next) / 100)}
          />
        </SettingsRow>
      )}
    </>
  )
}
