/**
 * Cursor paging over a newest-first list, the way the server pages runs, events, the inbox, storage and access.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Whether `before` names a row of `items`, or is absent. A list the server pages by an id it looks up refuses an
 * unknown cursor, so its handler checks this first and fails as that list does: runs and the inbox with `Missing`,
 * events and access lists with `Invalid`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const knownCursor = <A>(items: ReadonlyArray<A>, before: string | undefined, cursorOf: (item: A) => string) =>
  before === undefined || items.some((item) => cursorOf(item) === before)

/**
 * The page of `items` after the record whose cursor is `before`, `size` long. `next` is the last row's cursor when
 * more rows follow, and `null` on the last page. A list the server pages by key, such as storage, passes `follows`,
 * which says whether a row comes after the cursor in the list's order. An unknown cursor then still pages past it, as
 * after its row was deleted. Without `follows`, a cursor no row has starts from the top, so check `knownCursor` first.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const cursorPage = <A>(
  items: ReadonlyArray<A>,
  before: string | undefined,
  size: number,
  cursorOf: (item: A) => string,
  follows?: (item: A, before: string) => boolean
): { readonly items: ReadonlyArray<A>; readonly next: string | null } => {
  const known = before === undefined ? -1 : items.findIndex((item) => cursorOf(item) === before)
  const after = before !== undefined && known === -1 && follows
    ? items.findIndex((item) => follows(item, before))
    : known + 1
  const start = after === -1 ? items.length : after
  const shown = items.slice(start, start + size)
  const last = shown.at(-1)

  return { items: shown, next: last !== undefined && start + size < items.length ? cursorOf(last) : null }
}
