import { type ComponentType, type ReactNode, useCallback, useMemo, useState } from "react"

import { AtSignIcon, BellIcon, FlaskConicalIcon, MailIcon, MegaphoneIcon } from "@envoyos/ui/icons"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Switch",
  group: "Forms",
  order: 11,
  lead: "Turns a setting on or off.",
  uses: ["@ui-sdk/react/switch", "web-haptics", "torph"]
}

const PROPS = [
  {
    name: "checked / defaultChecked",
    type: "boolean",
    description: "Controlled or starting state."
  },
  {
    name: "onCheckedChange",
    type: "(checked, details) => void",
    description: "Also plays a selection haptic."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "22×14, 30×20 or 44×26."
  },
  {
    name: "disabled / readOnly",
    type: "boolean",
    default: "false",
    description: "Native form behaviour."
  }
] as const

interface Row {
  readonly label: string
  readonly description: string
  readonly Icon: ComponentType<{ readonly className?: string }>
  readonly defaultChecked: boolean
  readonly disabled?: boolean
}

const ROWS: ReadonlyArray<Row> = [
  {
    label: "Weekly summary",
    description: "A Monday email with your projects' activity",
    Icon: MailIcon,
    defaultChecked: true
  },
  {
    label: "Mentions and comments",
    description: "When someone replies to you or mentions you",
    Icon: AtSignIcon,
    defaultChecked: true
  },
  {
    label: "Product news",
    description: "New features, about once a month",
    Icon: MegaphoneIcon,
    defaultChecked: false
  },
  {
    label: "Early access features",
    description: "Available on the Team plan",
    Icon: FlaskConicalIcon,
    defaultChecked: false,
    disabled: true
  }
]

function SettingRow({
  label,
  description,
  Icon,
  children
}: {
  readonly label: string
  readonly description: ReactNode
  readonly Icon: ComponentType<{ readonly className?: string }>
  readonly children: ReactNode
}) {
  return (
    <Label className="flex w-full items-center gap-3 px-3 py-3 wrap-anywhere">
      <Icon aria-hidden="true" className="size-5 shrink-0 text-icon" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-medium text-fg">{label}</span>
        <span className="text-[13px] font-normal text-fg-subtle">{description}</span>
      </span>
      {children}
    </Label>
  )
}

function PushRow() {
  const [on, setOn] = useState(true)
  const change = useCallback((checked: boolean) => setOn(checked), [])
  const status = useMemo(
    () => (
      <TextMorph className={on ? "text-fg-subtle" : "text-warning-fg"}>
        {on ? "On this device and the mobile app" : "Off. You may miss updates."}
      </TextMorph>
    ),
    [on]
  )
  return (
    <SettingRow
      label="Push notifications"
      description={status}
      Icon={BellIcon}
    >
      <Switch checked={on} onCheckedChange={change} />
    </SettingRow>
  )
}

export default function SwitchPage() {
  return (
    <>
      <Section title="Sizes">
        <Preview code={`<Switch size="sm" />\n<Switch />\n<Switch size="lg" />`}>
          <Specimen label="sm">
            <Switch size="sm" defaultChecked aria-label="Small" />
          </Specimen>
          <Specimen label="md">
            <Switch defaultChecked aria-label="Medium" />
          </Specimen>
          <Specimen label="lg">
            <Switch size="lg" defaultChecked aria-label="Large" />
          </Specimen>
          <Specimen label="sm off">
            <Switch size="sm" aria-label="Small, off" />
          </Specimen>
          <Specimen label="md off">
            <Switch aria-label="Medium, off" />
          </Specimen>
          <Specimen label="lg off">
            <Switch size="lg" aria-label="Large, off" />
          </Specimen>
          <Specimen label="disabled">
            <Switch disabled aria-label="Disabled" />
          </Specimen>
          <Specimen label="disabled on">
            <Switch disabled defaultChecked aria-label="Disabled and on" />
          </Specimen>
        </Preview>
      </Section>

      <Section title="In a list">
        <Preview
          height="lg"
          code={`<Label>\n  <BellIcon />\n  <span>\n    Push notifications\n    <span>On this device and the mobile app</span>\n  </span>\n  <Switch checked={on} onCheckedChange={setOn} />\n</Label>`}
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-lg bg-bg shadow-hairline [&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            <PushRow />
            {ROWS.map((row) => (
              <SettingRow key={row.label} label={row.label} description={row.description} Icon={row.Icon}>
                <Switch defaultChecked={row.defaultChecked} {...(row.disabled ? { disabled: true } : {})} />
              </SettingRow>
            ))}
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
