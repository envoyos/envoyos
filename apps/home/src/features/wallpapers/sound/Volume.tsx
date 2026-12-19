/**
 * Sound permission and levels last only for the current Home tab.
 * @stability unstable
 * @since 0.0.1
 */
import { Label } from "@envoyos/ui/label"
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

/** @internal */
export function Volume({ prefs: p }: { prefs: Preferences }) {
  const { sound } = p

  return (
    <div className="space-y-3 text-xs">
      <Label className="flex items-center justify-between gap-3">
        Wallpaper sound
        <Switch checked={sound.enabled} onCheckedChange={sound.enable} />
      </Label>
      {sound.enabled && (
        <>
          <Level label="Master volume" value={sound.volume} change={sound.change} />
          <p className="text-fg-muted">Plays on the desktop until you reload this tab.</p>
          {sound.error && <p role="alert">{sound.error}</p>}
        </>
      )}
    </div>
  )
}
