/**
 * Typed search parameters for routes that own their reads.
 * @stability unstable
 * @since 0.0.1
 */

// The router parses each search value as JSON, so an ID made of digits arrives as a number.
function text(value: unknown): string | undefined {
  if (typeof value === "string") return value || undefined
  if (typeof value === "number") return String(value)

  return undefined
}

/**
 * The open record and the page cursor of a list route. Other parameters, such as `since`, stay in the URL for the
 * shell.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function listSearch(search: Record<string, unknown>): { id?: string | undefined; before?: string | undefined } {
  return { id: text(search.id), before: text(search.before) }
}
