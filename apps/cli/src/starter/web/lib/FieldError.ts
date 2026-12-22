/**
 * The generated `web/src/lib/fieldError.ts`: the message a form field shows.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `lib/fieldError.ts`.
 * @internal
 */
export const fieldError = `import { Predicate } from "effect"

export interface FieldMeta {
  readonly isTouched: boolean
  readonly errors: ReadonlyArray<unknown>
}

// The first Schema issue once the person has edited the field or tried to submit.
export function fieldError(meta: FieldMeta) {
  if (!meta.isTouched) return undefined

  const first = meta.errors.find((error) => error !== undefined && error !== null)
  if (typeof first === "string") return first

  return Predicate.hasProperty(first, "message") && typeof first.message === "string" ? first.message : undefined
}
`
