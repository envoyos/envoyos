import { type ChangeEvent, useCallback, useState } from "react"

import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { NativeSelect, NativeSelectGroup, NativeSelectOption } from "@envoyos/ui/native-select"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Native select",
  group: "Forms",
  order: 16,
  lead: "The browser's own select, styled like Input.",
  uses: ["@ui-sdk/react/field", "torph"]
}

const SIZES = ["sm", "md", "lg"] as const

function Plans() {
  return (
    <>
      <NativeSelectOption value="">Choose a plan</NativeSelectOption>
      <NativeSelectOption value="free">Free</NativeSelectOption>
      <NativeSelectOption value="pro">Pro</NativeSelectOption>
      <NativeSelectOption value="team">Team, billed per seat with annual invoicing</NativeSelectOption>
    </>
  )
}

const PLAN_DETAILS: Record<string, string> = {
  "": "You can change plans at any time.",
  free: "Free for up to 3 projects and 2 teammates.",
  pro: "$12 a month for unlimited projects.",
  team: "$12 per seat a month, invoiced once a year."
}

function PlanField() {
  const [plan, setPlan] = useState("")
  const change = useCallback((event: ChangeEvent<HTMLSelectElement>) => setPlan(event.target.value), [])
  return (
    <Field>
      <FieldLabel>Plan</FieldLabel>
      <NativeSelect name="plan" value={plan} onChange={change}>
        <Plans />
      </NativeSelect>
      <FieldDescription>
        <TextMorph>{PLAN_DETAILS[plan] ?? ""}</TextMorph>
      </FieldDescription>
    </Field>
  )
}

const PROPS = [
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "24, 32 or 44px, like Input. md grows to 44px on touch screens."
  },
  {
    name: "aria-invalid",
    type: "boolean",
    description: "Tints it red."
  },
  { name: "disabled", type: "boolean", description: "Or from the surrounding Field." },
  {
    name: "…select props",
    type: "ComponentProps<\"select\">",
    description: "Any native select prop."
  }
] as const

export default function NativeSelectPage() {
  return (
    <>
      <Section title="In a field">
        <Preview
          code={`<Field>
  <FieldLabel>Plan</FieldLabel>
  <NativeSelect name="plan" value={plan} onChange={(event) => setPlan(event.target.value)}>
    <NativeSelectOption value="">Choose a plan</NativeSelectOption>
    <NativeSelectOption value="free">Free</NativeSelectOption>
  </NativeSelect>
  <FieldDescription>{PLAN_DETAILS[plan]}</FieldDescription>
</Field>`}
        >
          <div className="w-full max-w-[320px]">
            <PlanField />
          </div>
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview>
          {SIZES.map((size) => (
            <Specimen key={size} label={size} className="w-full max-w-[220px]">
              <NativeSelect size={size} defaultValue="pro" aria-label="Plan">
                <Plans />
              </NativeSelect>
            </Specimen>
          ))}
        </Preview>
      </Section>

      <Section title="States">
        <Preview>
          <div className="grid w-full max-w-[640px] grid-cols-1 gap-5 sm:grid-cols-2">
            <Field invalid>
              <FieldLabel>Plan</FieldLabel>
              <NativeSelect defaultValue="">
                <Plans />
              </NativeSelect>
              <FieldError>Choose a plan to continue.</FieldError>
            </Field>
            <Field disabled>
              <FieldLabel>Workspace</FieldLabel>
              <NativeSelect defaultValue="acme">
                <NativeSelectOption value="acme">Acme Inc.</NativeSelectOption>
              </NativeSelect>
              <FieldDescription>Managed by your administrator.</FieldDescription>
            </Field>
            <Field className="max-w-[200px]">
              <FieldLabel>Narrow</FieldLabel>
              <NativeSelect defaultValue="team">
                <Plans />
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel>Meeting time</FieldLabel>
              <NativeSelect defaultValue="08">
                <NativeSelectGroup label="Morning">
                  <NativeSelectOption value="07">07:00</NativeSelectOption>
                  <NativeSelectOption value="08">08:00</NativeSelectOption>
                </NativeSelectGroup>
                <NativeSelectGroup label="Evening">
                  <NativeSelectOption value="18">18:00</NativeSelectOption>
                  <NativeSelectOption value="21">21:00</NativeSelectOption>
                </NativeSelectGroup>
              </NativeSelect>
            </Field>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
