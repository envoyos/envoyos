/**
 * State shared by the form's parts: the value and error models, the context that carries errors and pending state,
 * and the hook that reads it.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext, use } from "react"

/**
 * The form's values by field name. A name submitted more than once, like a checkbox group, is a list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FormValues = Readonly<Record<string, FormDataEntryValue | ReadonlyArray<FormDataEntryValue>>>

/**
 * A message per field name; `undefined` means the field is fine.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FormFieldErrors = Readonly<Record<string, string | undefined>>

/**
 * What a submit handler can return when the server says no.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface FormIssues {
  readonly fields?: FormFieldErrors
  /** A problem with the whole form, like "Couldn't reach the server". */
  readonly form?: string
}

/**
 * What `Form` shares with its parts: field errors, each failing field's label, the form error, whether a submit is
 * pending, and a way to focus a field by name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface FormState {
  readonly errors: FormFieldErrors
  /** The visible label of each field with an error, read when the errors arrive. */
  readonly labels: Readonly<Record<string, string>>
  readonly formError: string | undefined
  readonly pending: boolean
  readonly focusField: (name: string) => void
}

/**
 * Carries the `FormState` of the nearest `Form`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const FormContext = createContext<FormState | null>(null)

/**
 * The form's errors and pending state, for parts of your own.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useForm(): FormState {
  const state = use(FormContext)
  if (!state) throw new Error("useForm must be used inside a Form")

  return state
}

/**
 * Keeps the field errors that have a message, dropping `undefined` and empty entries.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function onlyErrors(errors: FormFieldErrors): Record<string, string> {
  const kept: Record<string, string> = Object.create(null)
  for (const [name, message] of Object.entries(errors)) {
    if (message !== undefined && message !== "") kept[name] = message
  }

  return kept
}
