import { useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { Checkbox, CheckboxGroup } from "@envoyos/tide-ui/checkbox"
import { Label } from "@envoyos/tide-ui/label"
import { CheckIcon } from "lucide-react"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Checkbox",
  group: "Forms",
  order: 9,
  lead: "Toggles one option, or a group.",
  uses: ["@ui-sdk/react/checkbox", "motion", "web-haptics", "torph"]
}

const SECTIONS: Array<string> = ["Product updates", "Security alerts", "Billing receipts", "Weekly summary"]
const DEFAULT_SECTIONS = ["Security alerts", "Billing receipts"]

const PROPS = [
  {
    name: "checked / defaultChecked",
    type: "boolean | \"indeterminate\"",
    description: "Controlled or starting state."
  },
  {
    name: "onCheckedChange",
    type: "(checked, details) => void",
    description: "Also plays a selection haptic."
  },
  {
    name: "parent",
    type: "boolean",
    description: "Inside a CheckboxGroup: checks or clears all, and shows mixed."
  },
  {
    name: "disabled / readOnly / required",
    type: "boolean",
    default: "false",
    description: "Native form behaviour."
  },
  { name: "name / value", type: "string", description: "What it submits while checked." }
] as const

function EmailTopicPicker() {
  const [value, setValue] = useState<Array<string>>(DEFAULT_SECTIONS)
  const change = useCallback((next: Array<string>) => setValue(next), [])
  return (
    <CheckboxGroup
      value={value}
      onValueChange={change}
      allValues={SECTIONS}
      aria-label="Email topics"
    >
      <div className="flex items-center justify-between gap-6">
        <Label className="font-semibold">
          <Checkbox parent />
          Email me about
        </Label>
        <TextMorph className="text-[13px] text-fg-subtle tabular-nums">
          {`${value.length} of ${SECTIONS.length}`}
        </TextMorph>
      </div>
      <div className="flex flex-col gap-3 pl-7">
        {SECTIONS.map((section) => (
          <Label key={section} className="text-sm font-normal">
            <Checkbox value={section} />
            {section}
          </Label>
        ))}
      </div>
    </CheckboxGroup>
  )
}

function Consent() {
  const [accepted, setAccepted] = useState(false)
  const [created, setCreated] = useState(false)
  const change = useCallback((checked: boolean | "indeterminate") => {
    setAccepted(checked === true)
    setCreated(false)
  }, [])
  const create = useCallback(() => setCreated(true), [])
  return (
    <div className="flex w-full max-w-80 flex-col gap-4">
      <Label>
        <Checkbox checked={accepted} onCheckedChange={change} />
        Accept the terms of service
      </Label>
      <Label>
        <Checkbox defaultChecked />
        Send me a weekly summary
      </Label>
      <Label className="items-start leading-snug">
        <Checkbox className="mt-px" />
        Keep me signed in on this device for 30 days, and ask me to confirm again before any change to billing or
        security settings
      </Label>
      <Label>
        <Checkbox disabled />
        Enable beta features (coming soon)
      </Label>
      <Button disabled={!accepted} onClick={create} className="mt-1 self-start">
        {created ? <CheckIcon aria-hidden="true" /> : null}
        <TextMorph>{created ? "Account created" : "Create account"}</TextMorph>
      </Button>
    </div>
  )
}

export default function CheckboxPage() {
  return (
    <>
      <Section title="States">
        <Preview
          code={`<Checkbox />\n<Checkbox defaultChecked />\n<Checkbox defaultChecked="indeterminate" />\n<Checkbox disabled />\n<Checkbox aria-invalid />`}
        >
          <Specimen label="unchecked">
            <Checkbox aria-label="Unchecked" />
          </Specimen>
          <Specimen label="checked">
            <Checkbox defaultChecked aria-label="Checked" />
          </Specimen>
          <Specimen label="indeterminate">
            <Checkbox defaultChecked="indeterminate" aria-label="Indeterminate" />
          </Specimen>
          <Specimen label="disabled">
            <Checkbox disabled aria-label="Disabled" />
          </Specimen>
          <Specimen label="disabled on">
            <Checkbox disabled defaultChecked aria-label="Disabled and checked" />
          </Specimen>
          <Specimen label="invalid">
            <Checkbox aria-invalid aria-label="Invalid" />
          </Specimen>
        </Preview>
      </Section>

      <Section title="With a label">
        <Preview
          height="lg"
          code={`<Label>\n  <Checkbox checked={accepted} onCheckedChange={setAccepted} />\n  Accept the terms of service\n</Label>\n<Button disabled={!accepted}>Create account</Button>`}
        >
          <Consent />
        </Preview>
      </Section>

      <Section title="Group with a parent">
        <Preview
          height="lg"
          code={`<CheckboxGroup allValues={sections}>\n  <Checkbox parent />\n  {sections.map((s) => <Checkbox value={s} />)}\n</CheckboxGroup>`}
        >
          <EmailTopicPicker />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
