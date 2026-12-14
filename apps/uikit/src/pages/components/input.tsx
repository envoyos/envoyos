import { useCallback, useState } from "react"

import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { CircleCheckIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Input",
  group: "Forms",
  order: 1,
  lead: "A text field.",
  uses: ["@ui-sdk/react/input", "torph"]
}

const NAME_LIMIT = 32
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function ProfileFields() {
  const [name, setName] = useState("Evan You")
  const [email, setEmail] = useState("evan@")
  const [checked, setChecked] = useState(true)
  const changeName = useCallback((value: string) => setName(value), [])
  const changeEmail = useCallback((value: string) => {
    setEmail(value)
    setChecked(false)
  }, [])
  const check = useCallback(() => setChecked(true), [])
  const tooLong = name.length > NAME_LIMIT
  const emailValid = EMAIL.test(email.trim())
  const emailInvalid = checked && email.trim() !== "" && !emailValid
  return (
    <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
      <Field invalid={tooLong}>
        <FieldLabel>
          Display name
          <TextMorph className="text-[13px] font-normal text-fg-subtle tabular-nums">
            {`${name.length}/${NAME_LIMIT}`}
          </TextMorph>
        </FieldLabel>
        <Input value={name} onValueChange={changeName} placeholder="Evan You" autoComplete="name" />
        {tooLong ?
          <FieldError>Keep it to {NAME_LIMIT} characters</FieldError> :
          <FieldDescription>Shown on your profile and in comments.</FieldDescription>}
      </Field>
      <Field invalid={emailInvalid}>
        <FieldLabel>Email</FieldLabel>
        <Input
          type="email"
          value={email}
          onValueChange={changeEmail}
          onBlur={check}
          placeholder="you@example.com"
          autoComplete="email"
        />
        {emailInvalid ?
          <FieldError>Enter an email like name@example.com</FieldError> :
          checked && emailValid ?
          (
            <FieldDescription className="flex items-center gap-1.5 text-valid-fg">
              <CircleCheckIcon aria-hidden="true" className="size-[15px]" />
              We&apos;ll send a confirmation link here
            </FieldDescription>
          ) :
          <FieldDescription>Checked when you leave the field.</FieldDescription>}
      </Field>
    </div>
  )
}

const PROPS = [
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "24, 32 or 44px tall. md grows to 44px on touch screens."
  },
  { name: "value", type: "string", description: "The value, for a controlled field." },
  {
    name: "defaultValue",
    type: "string",
    description: "The starting value."
  },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs when the value changes."
  },
  { name: "disabled", type: "boolean", default: "false", description: "Dims it and stops input." },
  {
    name: "readOnly",
    type: "boolean",
    default: "false",
    description: "Focusable and submitted, but fixed."
  },
  {
    name: "aria-invalid",
    type: "boolean",
    description: "Set by a Field when invalid; tints the well red."
  }
] as const

export default function InputPage() {
  return (
    <>
      <Section title="Default">
        <Preview code={`<Input placeholder="Project name" />`}>
          <Input placeholder="Project name" aria-label="Project name" className="max-w-80" />
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview code={`<Input size="sm" />\n<Input size="md" />\n<Input size="lg" />`}>
          <div className="flex w-full max-w-80 flex-col gap-4">
            <Specimen label="sm, 24" className="items-stretch">
              <Input size="sm" placeholder="Search teammates" aria-label="Search teammates" />
            </Specimen>
            <Specimen label="md, 32" className="items-stretch">
              <Input placeholder="shadcn" aria-label="Username" />
            </Specimen>
            <Specimen label="lg, 44" className="items-stretch">
              <Input size="lg" placeholder="Ask anything" aria-label="Question" />
            </Specimen>
          </div>
        </Preview>
      </Section>

      <Section title="States">
        <Preview
          code={`<Input defaultValue="emilkowalski" />\n<Input disabled defaultValue="admin" />\n<Input readOnly defaultValue="guillermo@example.com" />\n<Field invalid><Input defaultValue="emil kowalski" /></Field>`}
        >
          <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel>Filled</FieldLabel>
              <Input defaultValue="emilkowalski" />
            </Field>
            <Field disabled>
              <FieldLabel>Disabled</FieldLabel>
              <Input defaultValue="admin" />
            </Field>
            <Field>
              <FieldLabel>Read-only</FieldLabel>
              <Input readOnly defaultValue="guillermo@example.com" />
            </Field>
            <Field invalid>
              <FieldLabel>Invalid</FieldLabel>
              <Input defaultValue="emil kowalski" />
            </Field>
            <Field>
              <FieldLabel>Empty</FieldLabel>
              <Input placeholder="Placeholder text" />
            </Field>
            <Field>
              <FieldLabel>Long value</FieldLabel>
              <Input defaultValue="a-very-long-project-name-that-is-far-too-wide-for-this-field-to-show" />
            </Field>
          </div>
        </Preview>
      </Section>

      <Section title="With help and errors">
        <Preview
          code={`<Field invalid={tooLong}>
  <FieldLabel>Display name <span>{name.length}/32</span></FieldLabel>
  <Input value={name} onValueChange={setName} />
  {tooLong ? <FieldError>Keep it to 32 characters</FieldError> : <FieldDescription>…</FieldDescription>}
</Field>`}
        >
          <ProfileFields />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
