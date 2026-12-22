/**
 * The Form page of the UI kit catalog. Validation, field errors, a summary and a pending submit button.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import CreateProject, { source as createProjectSource } from "../../examples/form/CreateProject.tsx?example"
import FormError, { source as formErrorSource } from "../../examples/form/FormError.tsx?example"
import InviteForm, { source as inviteFormSource } from "../../examples/form/InviteForm.tsx?example"
import NativeChecks, { source as nativeChecksSource } from "../../examples/form/NativeChecks.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Form",
  group: "Forms",
  order: 23,
  lead: "Validation, field errors, a summary and a pending submit button.",
  uses: ["@ui-sdk/react/field"]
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

/**
 * Renders the Form page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function FormPage() {
  return (
    <>
      <Section
        title="With TanStack Form and Effect Schema"
        lead="The way to build an app form: TanStack Form holds the values, one Effect Schema validates them, and the kit's Field shows each error under its control."
      >
        <Preview height="lg" code={inviteFormSource}>
          <InviteForm />
        </Preview>
        <Note tone="do">
          Keep shared rules like the email schema in one module and import them, so every form checks an address the
          same way.
        </Note>
      </Section>

      <Section
        title="The kit's Form"
        lead="For a small form without TanStack Form: Form reads the values on submit, runs validate, and wires each FormField to its error."
      >
        <Preview height="xl" code={createProjectSource}>
          <CreateProject />
        </Preview>
      </Section>

      <Section title="Native checks only">
        <Preview code={nativeChecksSource}>
          <NativeChecks />
        </Preview>
      </Section>

      <Section title="Form error">
        <Preview code={formErrorSource}>
          <FormError />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
