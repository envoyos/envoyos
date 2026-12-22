/**
 * The message a form field shows.
 * @stability unstable
 * @since 0.0.1
 */
import { Predicate } from "effect"

/**
 * The first error of a TanStack Form field once the owner has edited it or tried to submit. Schema validators put
 * one Standard Schema issue per field, whose message is the sentence the field shows.
 *
 * ```tsx
 * import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
 * import { fieldError } from "./lib/fieldError.ts"
 *
 * <form.Field name="limit">
 *   {(field) => {
 *     const error = fieldError(field.state.meta)
 *     return (
 *       <Field invalid={!!error}>
 *         <FieldLabel>Limit (USD)</FieldLabel>
 *         <Input value={field.state.value} onChange={(event) => field.handleChange(event.currentTarget.value)} />
 *         {error && <FieldError role="alert">{error}</FieldError>}
 *       </Field>
 *     )
 *   }}
 * </form.Field>
 * ```
 * @stability unstable
 * @category forms
 * @since 0.0.1
 */
export function fieldError(meta: { readonly isTouched: boolean; readonly errors: ReadonlyArray<unknown> }) {
  if (!meta.isTouched) return undefined

  const first = meta.errors.find((error) => error !== undefined && error !== null)
  if (typeof first === "string") return first

  return Predicate.hasProperty(first, "message") && typeof first.message === "string" ? first.message : undefined
}
