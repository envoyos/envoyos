/**
 * Cursor paging over a newest-first list, the way the server pages runs, events, the inbox, storage and access.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The page of `items` after the record whose cursor is `before`, `size` long. `next` is the last row's cursor when
 * more rows follow, and `null` on the last page. A cursor no row has starts from the top.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const cursorPage = <A>(
  items: ReadonlyArray<A>,
  before: string | undefined,
  size: number,
  cursorOf: (item: A) => string
): { readonly items: ReadonlyArray<A>; readonly next: string | null } => {
  const start = before === undefined ? 0 : items.findIndex((item) => cursorOf(item) === before) + 1
  const shown = items.slice(start, start + size)
  const last = shown.at(-1)

  return { items: shown, next: last !== undefined && start + size < items.length ? cursorOf(last) : null }
}
