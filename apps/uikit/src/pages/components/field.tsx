import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Anatomy, { source as anatomySource } from "../../examples/field/Anatomy.tsx?example"
import FieldSetGroup, { source as fieldSetGroupSource } from "../../examples/field/FieldSetGroup.tsx?example"
import States, { source as statesSource } from "../../examples/field/States.tsx?example"
import Validation, { source as validationSource } from "../../examples/field/Validation.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Field",
  group: "Forms",
  order: 4,
  lead: "Label, control, help and error in one column.",
  uses: ["@ui-sdk/react/field", "motion", "web-haptics"]
}

const PROPS = [
  {
    name: "invalid",
    type: "boolean",
    description: "Marks the field as having an error."
  },
  {
    name: "disabled",
    type: "boolean",
    default: "false",
    description: "Disables the control and dims every part."
  },
  {
    name: "name",
    type: "string",
    description: "The name the control submits under when it has none."
  },
  {
    name: "FieldError match",
    type: "boolean | ValidityKey",
    description: "When to show the error."
  }
] as const

export default function FieldPage() {
  return (
    <>
      <Section title="Anatomy">
        <Preview code={anatomySource}>
          <Anatomy />
        </Preview>
      </Section>

      <Section title="Validation">
        <Preview height="lg" code={validationSource}>
          <Validation />
        </Preview>
        <Note>
          For a whole form, hold the values in TanStack Form and validate them with Effect Schema, as the{" "}
          <a href="/components/form">Form</a> page shows.
        </Note>
      </Section>

      <Section title="States">
        <Preview code={statesSource}>
          <States />
        </Preview>
      </Section>

      <Section title="Field set">
        <Preview height="lg" code={fieldSetGroupSource}>
          <FieldSetGroup />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
