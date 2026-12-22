/**
 * Form example: TanStack Form validated by an Effect Schema, with kit fields and a pending submit.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { toast } from "@envoyos/ui/toast"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

// Define the email rule once, beside the app's other schemas, and reuse it in every form that asks for one.
const Email = Schema.String.check(
  Schema.isNonEmpty({ message: "Enter an email address." }),
  Schema.makeFilter((email) => {
    const at = email.indexOf("@")
    const dot = email.lastIndexOf(".")
    const shaped = at > 0 && at === email.lastIndexOf("@") && dot > at + 1 && dot < email.length - 1

    return (shaped && !email.includes(" ")) || "Enter an email like ana@example.com."
  })
)

const Invite = Schema.Struct({
  name: Schema.String.check(Schema.makeFilter((name) => name.trim() !== "" || "Enter their name.")),
  email: Email
})

/**
 * TanStack Form validated by an Effect Schema, with kit fields and a pending submit.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InviteForm() {
  const form = useForm({
    defaultValues: { name: "", email: "" },
    validators: { onChange: Schema.toStandardSchemaV1(Invite) },
    // Stands in for the request that sends the invite. The form stays pending until the promise settles.
    onSubmit: ({ value, formApi }) =>
      new Promise((resolve) => setTimeout(resolve, 900)).then(() => {
        toast.success(`Invited ${value.name} at ${value.email}`)
        formApi.reset()
      })
  })

  return (
    <form
      noValidate
      className="flex w-full max-w-[400px] flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="name">
        {(field) => {
          const error = field.state.meta.isTouched ? field.state.meta.errors[0]?.message : undefined

          // Field sets aria-invalid on the input and points its aria-describedby at the description and error.
          return (
            <Field invalid={error !== undefined}>
              <FieldLabel>Name</FieldLabel>
              <Input
                value={field.state.value}
                onValueChange={(value) => field.handleChange(value)}
                onBlur={field.handleBlur}
                autoComplete="name"
                placeholder="Mira Okafor"
              />
              {error === undefined ? null : <FieldError>{error}</FieldError>}
            </Field>
          )
        }}
      </form.Field>
      <form.Field name="email">
        {(field) => {
          const error = field.state.meta.isTouched ? field.state.meta.errors[0]?.message : undefined

          return (
            <Field invalid={error !== undefined}>
              <FieldLabel>Email</FieldLabel>
              <Input
                type="email"
                value={field.state.value}
                onValueChange={(value) => field.handleChange(value)}
                onBlur={field.handleBlur}
                autoComplete="email"
                placeholder="mira@example.com"
              />
              {error === undefined ?
                <FieldDescription>The invite goes to this address.</FieldDescription> :
                <FieldError>{error}</FieldError>}
            </Field>
          )
        }}
      </form.Field>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button type="submit" block loading={submitting}>
            Send invite
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
