import { Switch } from "@envoyos/tide-ui/switch"
import { type ReactNode, useCallback } from "react"
import type { Settings } from "../shared/Settings.ts"

/** One of the options page's sections: a heading and its rows on a card. */
export function Section(
  { id, title, children }: { readonly id?: string; readonly title: string; readonly children: ReactNode }
) {
  return (
    <section id={id} aria-labelledby={`${title}-heading`} className="flex scroll-mt-6 flex-col gap-3">
      <h2 id={`${title}-heading`} className="text-[15px] font-semibold">{title}</h2>
      <div className="flex flex-col gap-5 rounded-xl p-4 shadow-hairline">{children}</div>
    </section>
  )
}

/** A setting turned on or off: its name, a short line under it, and the switch at the end. */
export function SwitchRow(
  { label, detail, children }: { readonly label: string; readonly detail: string; readonly children: ReactNode }
) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className="flex flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-[13px] text-fg-muted">{detail}</span>
      </span>
      {children}
    </label>
  )
}

type SwitchSetting = "captureInterface" | "captureAnalytics" | "paused" | "offline"

/** A switch for one of the settings that are on or off. */
export function SettingSwitch({
  settings,
  name,
  onChange
}: {
  readonly settings: Settings
  readonly name: SwitchSetting
  readonly onChange: (changes: Partial<Settings>) => void
}) {
  const change = useCallback((on: boolean) => onChange({ [name]: on }), [name, onChange])
  return <Switch checked={settings[name]} onCheckedChange={change} />
}
