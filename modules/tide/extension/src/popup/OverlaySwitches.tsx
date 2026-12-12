import { Label } from "@envoyos/tide-ui/label"
import { Switch } from "@envoyos/tide-ui/switch"
import { useCallback, useEffect, useState } from "react"
import { type OverlaySettings, readSettings, writeSettings } from "../shared/Settings.ts"

const PARTS = { on: "tide in X", dots: "Dots", ask: "Ask", check: "Check", badges: "Badges" } as const

export function OverlaySwitches({ offline }: { readonly offline: boolean }) {
  const [settings, setSettings] = useState<OverlaySettings | null>(null)
  useEffect(() => {
    void readSettings().then(({ overlay }) => setSettings(overlay))
  }, [])
  const change = useCallback((name: keyof OverlaySettings, on: boolean) => {
    if (settings === null) return
    const overlay = { ...settings, [name]: on }
    setSettings(overlay)
    void writeSettings({ overlay })
  }, [settings])

  if (settings === null) return null
  return (
    <section aria-label="tide in X" className="flex flex-wrap gap-x-3 gap-y-2">
      {(Object.keys(PARTS) as Array<keyof OverlaySettings>).map((name) => (
        <OverlaySwitch
          key={name}
          name={name}
          checked={!offline && settings.on && settings[name]}
          disabled={offline || (name !== "on" && !settings.on)}
          onChange={change}
        />
      ))}
    </section>
  )
}

function OverlaySwitch({ name, checked, disabled, onChange }: {
  readonly name: keyof OverlaySettings
  readonly checked: boolean
  readonly disabled: boolean
  readonly onChange: (name: keyof OverlaySettings, on: boolean) => void
}) {
  const change = useCallback((on: boolean) => onChange(name, on), [onChange, name])
  return (
    <Label className={name === "on" ? "w-full text-sm font-semibold" : "text-[13px]"}>
      <Switch size="sm" disabled={disabled} checked={checked} onCheckedChange={change} />
      {PARTS[name]}
    </Label>
  )
}
