/**
 * Keep credentials in the submitted form and out of client state.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Form, type FormProps, FormSummary } from "@envoyos/ui/form"
import { Input } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"

const minimumPasswordLength = 12

/** @internal */
export function PasswordFields({ create = false }: { create?: boolean }) {
  return (
    <>
      <Label className="block">
        Username
        <Input
          name="username"
          required
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          minLength={3}
          maxLength={32}
          pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,31}"
          title="3–32 characters. Start with a letter or number. You can also use dots, underscores and hyphens."
        />
      </Label>
      <Label className="block">
        {create ? "New password" : "Password"}
        <Input
          name="password"
          type="password"
          required
          autoComplete={create ? "new-password" : "current-password"}
          minLength={minimumPasswordLength}
          maxLength={128}
          placeholder={create ? `At least ${minimumPasswordLength} characters` : undefined}
        />
      </Label>
      <FormSummary minErrors={1} />
    </>
  )
}

/** @internal */
export function PasswordForm({ action, onSubmit }: {
  onSubmit: NonNullable<FormProps["onSubmit"]>
  action: "login" | "verify-review" | "verify-pairing" | "verify-owner" | "recover" | "change"
}) {
  const create = action === "change" || action === "recover"
  const label = action === "login" ?
    "Sign in" :
    action === "change" ?
    "Save new sign-in" :
    action === "recover"
    ? "Reset with recovery code"
    : "Verify with password"

  return (
    <Form method="post" onSubmit={onSubmit} className="grid w-full gap-3.5 text-left" data-password={action}>
      <PasswordFields create={create} />
      <Button type="submit" variant={action === "login" || action === "recover" ? "primary" : "secondary"}>
        {label}
      </Button>
    </Form>
  )
}
