import { type FormEvent, useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet
} from "@envoyos/tide-ui/field"
import { Input, InputAddon, InputGroup, InputGroupInput, InputIcon } from "@envoyos/tide-ui/input"
import { Switch } from "@envoyos/tide-ui/switch"
import { CircleCheckIcon, GlobeIcon, PlusIcon } from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Field",
  group: "Forms",
  order: 4,
  lead: "Label, control, help and error in one column.",
  uses: ["@ui-sdk/react/field", "motion", "web-haptics"]
}

/** Workspace addresses already in use, so claiming them again fails. */
const TAKEN = new Set(["acme", "globex", "initech", "umbrella", "hooli"])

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

const ADDRESS = /^[a-z\d-]{3,32}$/
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function WorkspaceForm() {
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<string | null>(null)
  const [slug, setSlug] = useState("")
  const [pending, setPending] = useState(false)
  const onSlug = useCallback((value: string) => {
    setSlug(value)
    setError(null)
    setCreated(null)
  }, [])
  const submit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const clean = slug.trim().toLowerCase()
      if (!clean) {
        setError("Choose an address first")
        return
      }
      if (!ADDRESS.test(clean)) {
        setError("Use 3 to 32 lowercase letters, numbers or hyphens")
        return
      }
      setPending(true)
      await wait(700)
      setPending(false)
      if (TAKEN.has(clean)) {
        setError(`${clean}.app.dev is already taken`)
        return
      }
      setCreated(`${clean}.app.dev`)
    },
    [slug]
  )
  return (
    <form onSubmit={submit} className="flex w-full max-w-96 flex-col gap-4" noValidate>
      <Field invalid={error !== null}>
        <FieldLabel>Workspace address</FieldLabel>
        <InputGroup>
          <InputIcon>
            <GlobeIcon />
          </InputIcon>
          <InputGroupInput value={slug} onValueChange={onSlug} placeholder="my-team" autoComplete="off" />
          <InputAddon>.app.dev</InputAddon>
        </InputGroup>
        {error ?
          <FieldError>{error}</FieldError> :
          created ?
          (
            <FieldDescription className="flex items-center gap-1.5 text-valid-fg">
              <CircleCheckIcon aria-hidden="true" className="size-[15px]" />
              {created} is yours
            </FieldDescription>
          ) :
          <FieldDescription>Try acme to see it fail.</FieldDescription>}
      </Field>
      <Button type="submit" block loading={pending}>
        <PlusIcon aria-hidden="true" />
        Create workspace
      </Button>
    </form>
  )
}

export default function FieldPage() {
  return (
    <>
      <Section title="Anatomy">
        <Preview
          code={`<Field>
  <FieldLabel>Project name</FieldLabel>
  <Input placeholder="Marketing site" />
  <FieldDescription>Shown in the sidebar and in invitations.</FieldDescription>
</Field>`}
        >
          <Field className="max-w-96">
            <FieldLabel>Project name</FieldLabel>
            <Input placeholder="Marketing site" />
            <FieldDescription>Shown in the sidebar and in invitations.</FieldDescription>
          </Field>
        </Preview>
      </Section>

      <Section title="Validation">
        <Preview
          height="lg"
          code={`<Field invalid={error !== null}>\n  <FieldLabel>Workspace address</FieldLabel>\n  <InputGroup>…</InputGroup>\n  {error ? <FieldError>{error}</FieldError> : <FieldDescription>…</FieldDescription>}\n</Field>\n<Button type="submit" block loading={pending}>Create workspace</Button>`}
        >
          <WorkspaceForm />
        </Preview>
      </Section>

      <Section title="States">
        <Preview>
          <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
            <Field disabled>
              <FieldLabel>Workspace address</FieldLabel>
              <Input defaultValue="northwind" />
              <FieldDescription>The address is locked while a custom domain is connected.</FieldDescription>
            </Field>
            <Field invalid>
              <FieldLabel>Workspace address</FieldLabel>
              <Input defaultValue="north wind" />
              <FieldError>
                Addresses use lowercase letters, numbers and hyphens only, so replace the space between the words
              </FieldError>
            </Field>
          </div>
        </Preview>
      </Section>

      <Section title="Field set">
        <Preview
          height="lg"
          code={`<FieldSet>
  <FieldLegend>Profile</FieldLegend>
  <FieldGroup>…</FieldGroup>
</FieldSet>`}
        >
          <FieldSet className="w-full max-w-96">
            <FieldLegend>Profile</FieldLegend>
            <FieldGroup>
              <Field>
                <FieldLabel>Username</FieldLabel>
                <Input defaultValue="emilkowalski" />
              </Field>
              <Field>
                <FieldLabel>Display name</FieldLabel>
                <Input defaultValue="Emil Kowalski" />
              </Field>
              <Field>
                <FieldLabel>
                  Weekly summary
                  <Switch defaultChecked aria-label="Weekly summary" />
                </FieldLabel>
                <FieldDescription>A Monday email with activity across your projects.</FieldDescription>
              </Field>
            </FieldGroup>
          </FieldSet>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
