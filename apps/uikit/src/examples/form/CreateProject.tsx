/**
 * Form example: the kit's Form with a validate function, a server error and a summary.
 * @stability unstable
 * @since 0.0.1
 */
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

const TAKEN = new Set(["website", "mobile-app"])

const ADDRESS = /^[a-z\d-]{1,32}$/

function text(values: FormValues, name: string): string {
  const value = values[name]

  return typeof value === "string" ? value.trim() : ""
}

function validate(values: FormValues): FormFieldErrors {
  const slug = text(values, "slug")
  const description = text(values, "description")

  return {
    slug: slug === "" ?
      "Enter a project address." :
      ADDRESS.test(slug) ?
      undefined :
      "Use up to 32 lowercase letters, numbers or hyphens.",
    plan: text(values, "plan") === "" ? "Choose a plan for the project." : undefined,
    description: description.length > 160
      ? `Keep it to 160 characters; this is ${description.length}.`
      : undefined,
    terms: values["terms"] === undefined ? "Accept the terms to continue." : undefined
  }
}

// Stands in for the request. Returning field issues shows them as if the server said no.
function save(values: FormValues) {
  const slug = text(values, "slug")

  return new Promise((resolve) => setTimeout(resolve, 1200)).then(() => {
    if (TAKEN.has(slug)) return { fields: { slug: "That address is already in use." } }

    toast.success(`Created ${slug}`)

    return undefined
  })
}

/**
 * The kit's Form with a validate function, a server error and a summary.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function CreateProject() {
  return (
    <Form validate={validate} onSubmit={save} className="w-full max-w-[400px]">
      <FormSummary />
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
      <FormSubmit block>Create project</FormSubmit>
    </Form>
  )
}
