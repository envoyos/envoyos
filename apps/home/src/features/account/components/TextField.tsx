/**
 * One labelled text input bound to a TanStack Form field, with its error under it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { minimumPasswordLength } from "@envoyos/protocol/Identity"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input, type InputProps } from "@envoyos/ui/input"
import type { FormEvent, ReactNode } from "react"

import { fieldError } from "../model/fieldError.ts"

/**
 * The part of a TanStack Form field a text input needs.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface TextFieldApi {
  readonly name: string
  readonly state: {
    readonly value: string
    readonly meta: { readonly isTouched: boolean; readonly errors: ReadonlyArray<unknown> }
  }
  readonly handleChange: (value: string) => void
  readonly handleBlur: () => void
}

/**
 * A text input for `field`. The input is named after the field, so password managers and tests find it.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TextField({ field, label, ...input }: Omit<InputProps, "name" | "value" | "onChange"> & {
  readonly field: TextFieldApi
  readonly label: ReactNode
}) {
  const error = fieldError(field.state.meta)

  return (
    <Field invalid={!!error} className="gap-1 text-left">
      <FieldLabel>{label}</FieldLabel>
      <Input
        {...input}
        name={field.name}
        value={field.state.value}
        onChange={(event) => field.handleChange(event.currentTarget.value)}
        onBlur={field.handleBlur}
      />
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}

/**
 * Submit a form without the browser's own validation bubbles, then move focus to the first field that shows an
 * error, so a keyboard or screen reader user lands on it.
 *
 * @stability unstable
 * @category forms
 * @since 0.0.1
 */
export function submitForm(event: FormEvent<HTMLFormElement>, submit: () => Promise<void>) {
  event.preventDefault()

  const element = event.currentTarget

  // Errors render after the submit settles, so the invalid field is found on the next frame.
  void submit().then(() =>
    requestAnimationFrame(() => element.querySelector<HTMLElement>("[aria-invalid='true']")?.focus())
  )
}

/**
 * Input settings for the owner's username.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const usernameInput = {
  label: "Username",
  autoComplete: "username",
  autoCapitalize: "none",
  spellCheck: false,
  maxLength: 32
} as const

/**
 * Input settings for an existing password.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const passwordInput = {
  label: "Password",
  type: "password",
  autoComplete: "current-password",
  maxLength: 128
} as const

/**
 * Input settings for a new password.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const newPasswordInput = {
  label: "New password",
  type: "password",
  autoComplete: "new-password",
  maxLength: 128,
  placeholder: `At least ${minimumPasswordLength} characters`
} as const

/**
 * Input settings for the repeated new password.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const repeatInput = {
  label: "Repeat password",
  type: "password",
  autoComplete: "new-password",
  maxLength: 128
} as const
