/**
 * Username and password sign-in, also used to verify the owner again.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Enrollment } from "@envoyos/protocol/Identity"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { passwordAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { SignInForm } from "../model/signInForm.ts"
import { passwordInput, TextField, usernameInput } from "./TextField.tsx"

/**
 * Sign in with a password. `expect: "owner"` makes the server refuse a guest before it signs anyone in. The form
 * clears once the server accepts it.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PasswordForm({ action, label, primary = false, expect, fallback, onSignedIn }: {
  readonly action: string
  readonly label: string
  readonly primary?: boolean | undefined
  readonly expect?: "owner" | undefined
  readonly fallback: string
  readonly onSignedIn: (result: typeof Enrollment.Type) => void
}) {
  const { busy, run } = useCeremonyContext()
  const signIn = useAtomSet(passwordAtom, { mode: "promiseExit" })
  const form = useForm({
    defaultValues: { username: "", password: "" },
    validators: { onChange: Schema.toStandardSchemaV1(SignInForm) },
    onSubmit: ({ value }) =>
      run(
        () =>
          signIn({
            mode: "login",
            username: value.username.trim(),
            password: value.password,
            ...(expect && { expect })
          }),
        fallback,
        (result) => {
          form.reset()
          onSignedIn(result)
        }
      )
  })

  return (
    <form
      noValidate
      className="grid w-full gap-3.5 text-left"
      data-password={action}
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="username">{(field) => <TextField field={field} {...usernameInput} />}</form.Field>
      <form.Field name="password">{(field) => <TextField field={field} {...passwordInput} />}</form.Field>
      <Button type="submit" variant={primary ? "primary" : "secondary"} disabled={busy}>{label}</Button>
    </form>
  )
}
