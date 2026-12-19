import { Effect } from "effect"
import { useCallback, useRef } from "react"

import { Checkbox } from "@envoyos/ui/checkbox"
import { FieldDescription, FieldLabel } from "@envoyos/ui/field"
import {
  Form,
  FormField,
  FormFieldError,
  type FormFieldErrors,
  FormSubmit,
  FormSummary,
  type FormValues
} from "@envoyos/ui/form"
import { Input } from "@envoyos/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { Textarea } from "@envoyos/ui/textarea"
import { toast } from "@envoyos/ui/toast"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Form",
  group: "Forms",
  order: 20,
  lead: "Validation, field errors, a summary and a pending submit button.",
  uses: ["@ui-sdk/react/field"]
}

const TAKEN = new Set(["website", "mobile-app"])

function text(values: FormValues, name: string): string {
  const value = values[name]
  return typeof value === "string" ? value.trim() : ""
}

// A plain function. With Effect Schema, decode here and map each issue's path to its message.
function validate(values: FormValues): FormFieldErrors {
  const slug = text(values, "slug")
  const description = text(values, "description")
  return {
    slug: slug === "" ?
      "Enter a project address." :
      /^[a-z\d-]{1,32}$/.test(slug) ?
      undefined :
      "Use up to 32 lowercase letters, numbers or hyphens.",
    plan: text(values, "plan") === "" ? "Choose a plan for the project." : undefined,
    description: description.length > 160
      ? `Keep it to 160 characters; this is ${description.length}.`
      : undefined,
    terms: values["terms"] === undefined ? "Accept the terms to continue." : undefined
  }
}

const wait = (ms: number) => Effect.runPromise(Effect.sleep(ms))

async function save(values: FormValues) {
  await wait(1200)
  if (TAKEN.has(text(values, "slug").toLowerCase())) {
    return { fields: { slug: "That address is already in use." } }
  }
  toast.success(`Created ${text(values, "slug")}`)
  return undefined
}

async function subscribe(values: FormValues) {
  await wait(800)
  toast.success(`Subscribed ${text(values, "email")} to the weekly summary`)
}

function RetryForm() {
  const attempts = useRef(0)
  const send = useCallback(async (values: FormValues) => {
    await wait(900)
    attempts.current += 1
    if (attempts.current % 2 === 1) {
      return { form: "Couldn't reach the server. Check your connection and try again." }
    }
    toast.success(`Sent: ${text(values, "note")}`)
    return undefined
  }, [])
  return (
    <Form onSubmit={send} className="w-full max-w-[400px]">
      <FormSummary />
      <FormField name="note">
        <FieldLabel>Deploy note</FieldLabel>
        <Input name="note" defaultValue="Retry the deployment" />
        <FieldDescription>The first send fails; the retry goes through.</FieldDescription>
      </FormField>
      <FormSubmit>Send</FormSubmit>
    </Form>
  )
}

function ProjectFields() {
  return (
    <>
      <FormField name="slug">
        <FieldLabel>Project address</FieldLabel>
        <Input name="slug" placeholder="design-system" autoComplete="off" />
        <FieldDescription>Lowercase, no spaces. Try “website” to see a server error.</FieldDescription>
        <FormFieldError />
      </FormField>
      <FormField name="plan">
        <FieldLabel>Plan</FieldLabel>
        <Select name="plan">
          <SelectTrigger aria-label="Plan" placeholder="Choose a plan" className="w-full" />
          <SelectContent>
            <SelectItem value="free" label="Free">Free</SelectItem>
            <SelectItem value="team" label="Team, $12 per seat">Team, $12 per seat</SelectItem>
          </SelectContent>
        </Select>
        <FormFieldError />
      </FormField>
      <FormField name="description">
        <FieldLabel>Description</FieldLabel>
        <Textarea name="description" placeholder="What the project is about" />
        <FormFieldError />
      </FormField>
      <FormField name="terms">
        <div className="flex items-start gap-3">
          <Checkbox name="terms" value="yes" className="mt-px" />
          <FieldLabel className="text-[15px] leading-[22px] text-fg">
            I accept the terms of service and the privacy policy
          </FieldLabel>
        </div>
        <FormFieldError />
      </FormField>
    </>
  )
}

const PROPS = [
  {
    name: "validate",
    type: "(values) => FormFieldErrors | undefined | Promise<…>",
    description: "Runs after the browser's checks. Return a message per invalid field."
  },
  {
    name: "onSubmit",
    type: "(values, form) => void | FormIssues | Promise<…>",
    description: "Runs with valid values. Return FormIssues to show errors. A throw shows a generic form error."
  },
  { name: "FormField name", type: "string", description: "Wires a Field to the form's error for that name." },
  { name: "FormFieldError", type: "", description: "The field's message, under its control." },
  {
    name: "FormSummary minErrors",
    type: "number",
    default: "2",
    description: "Show the field error list at this count."
  },
  { name: "FormSubmit", type: "ButtonProps", description: "A submit Button, pending while submitting." },
  { name: "useForm()", type: "{ errors, formError, pending, focusField }", description: "For parts of your own." }
] as const

export default function FormPage() {
  return (
    <>
      <Section title="Create a project">
        <Preview
          height="xl"
          code={`<Form validate={validate} onSubmit={save}>
  <FormSummary />
  <FormField name="slug">
    <FieldLabel>Project address</FieldLabel>
    <Input name="slug" />
    <FormFieldError />
  </FormField>
  …
  <FormSubmit>Create project</FormSubmit>
</Form>`}
        >
          <Form validate={validate} onSubmit={save} className="w-full max-w-[400px]">
            <FormSummary />
            <ProjectFields />
            <FormSubmit block>Create project</FormSubmit>
          </Form>
        </Preview>
      </Section>

      <Section title="Native checks only">
        <Preview
          code={`<Form onSubmit={subscribe}>\n  <FormField name="email">\n    <FieldLabel>Email for the weekly summary</FieldLabel>\n    <Input name="email" type="email" required />\n    <FormFieldError />\n  </FormField>\n  <FormSubmit variant="secondary">Subscribe</FormSubmit>\n</Form>`}
        >
          <Form onSubmit={subscribe} className="w-full max-w-[400px]">
            <FormField name="email">
              <FieldLabel>Email for the weekly summary</FieldLabel>
              <Input name="email" type="email" required placeholder="you@example.com" />
              <FormFieldError />
            </FormField>
            <FormSubmit variant="secondary">Subscribe</FormSubmit>
          </Form>
        </Preview>
      </Section>

      <Section title="Form error">
        <Preview
          code={`<Form onSubmit={async () => ({ form: "Couldn't reach the server…" })}>\n  <FormSummary />\n  …\n  <FormSubmit>Send</FormSubmit>\n</Form>`}
        >
          <RetryForm />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
