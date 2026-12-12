import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { Input } from "@envoyos/tide-ui/input"
import { Textarea } from "@envoyos/tide-ui/textarea"
import { type ChangeEvent, useCallback } from "react"

/** A labelled text field of a form: one line, or several (`multiline`), with its hint and its error. */
export function TextField({
  label,
  value,
  error,
  description,
  placeholder,
  multiline = false,
  onChange,
  onBlur
}: {
  readonly label: string
  readonly value: string
  readonly error: string | undefined
  readonly description?: string
  readonly placeholder?: string
  readonly multiline?: boolean
  readonly onChange: (value: string) => void
  readonly onBlur: () => void
}) {
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(event.target.value),
    [onChange]
  )
  return (
    <Field invalid={error !== undefined}>
      <FieldLabel>{label}</FieldLabel>
      {multiline ?
        <Textarea value={value} onChange={change} onBlur={onBlur} placeholder={placeholder} rows={3} /> :
        (
          <Input
            value={value}
            onChange={change}
            onBlur={onBlur}
            placeholder={placeholder}
          />
        )}
      {error === undefined ?
        (description === undefined ? null : <FieldDescription>{description}</FieldDescription>) :
        <FieldError match>{error}</FieldError>}
    </Field>
  )
}

/** The error a form field shows: once it was touched or the form was sent. */
export const shownError = (meta: {
  readonly isTouched: boolean
  readonly errors: ReadonlyArray<{ readonly message?: string } | undefined>
}, submitted: boolean): string | undefined => meta.isTouched || submitted ? meta.errors[0]?.message : undefined
