/**
 * Switch example: a list of notification settings, one of which explains its current state.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { AtSignIcon, BellIcon, FlaskConicalIcon, MailIcon, MegaphoneIcon } from "@envoyos/ui/icons"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"
import { TextMorph } from "@envoyos/ui/text-morph"

const ROW_CLASS = "flex w-full items-center gap-3 px-3 py-3 wrap-anywhere"

const ICON_CLASS = "size-5 shrink-0 text-icon"

const SETTINGS = [
  {
    label: "Weekly summary",
    description: "A Monday email with your projects' activity",
    icon: <MailIcon aria-hidden="true" className={ICON_CLASS} />,
    defaultChecked: true,
    disabled: false
  },
  {
    label: "Mentions and comments",
    description: "When someone replies to you or mentions you",
    icon: <AtSignIcon aria-hidden="true" className={ICON_CLASS} />,
    defaultChecked: true,
    disabled: false
  },
  {
    label: "Product news",
    description: "New features, about once a month",
    icon: <MegaphoneIcon aria-hidden="true" className={ICON_CLASS} />,
    defaultChecked: false,
    disabled: false
  },
  {
    label: "Early access features",
    description: "Available on the Team plan",
    icon: <FlaskConicalIcon aria-hidden="true" className={ICON_CLASS} />,
    defaultChecked: false,
    disabled: true
  }
] as const

/**
 * A list of notification settings, one of which explains its current state.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SettingsList() {
  const [push, setPush] = useState(true)

  return (
    <div className="w-full max-w-[440px] overflow-hidden rounded-lg bg-bg shadow-hairline [&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)]">
      <Label className={ROW_CLASS}>
        <BellIcon aria-hidden="true" className={ICON_CLASS} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-medium text-fg">Push notifications</span>
          <TextMorph
            className={push ? "text-[13px] font-normal text-fg-subtle" : "text-[13px] font-normal text-warning-fg"}
          >
            {push ? "On this device and the mobile app" : "Off. You may miss updates."}
          </TextMorph>
        </span>
        <Switch checked={push} onCheckedChange={setPush} />
      </Label>
      {SETTINGS.map((setting) => (
        <Label key={setting.label} className={ROW_CLASS}>
          {setting.icon}
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-medium text-fg">{setting.label}</span>
            <span className="text-[13px] font-normal text-fg-subtle">{setting.description}</span>
          </span>
          <Switch defaultChecked={setting.defaultChecked} disabled={setting.disabled} />
        </Label>
      ))}
    </div>
  )
}
