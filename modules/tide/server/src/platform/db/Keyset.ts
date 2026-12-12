// Paging lists newest first by keyset: a page ends at the last row's time and key, and the next page starts strictly
// before them, so pages never repeat or skip a row while captures land. The cursor is opaque to clients: base64url
// JSON of `[epoch milliseconds, key]`.
import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import { type SQL, sql } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"

/**
 * Where a page starts: strictly before this time and key.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Cursor {
  readonly at: number
  readonly key: string
}

/**
 * A page of items and the token of the next, `null` on the last.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Page<A> {
  readonly items: ReadonlyArray<A>
  readonly nextPageToken: string | null
}

/**
 * A list's page size when the request names none.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const DEFAULT_PAGE_SIZE = 50

const PageToken = Schema.StringFromBase64Url.pipe(
  Schema.decodeTo(Schema.fromJsonString(Schema.Tuple([Schema.Number, Schema.String])))
)

/**
 * The cursor in a request's `pageToken`, none for the first page; a token tide didn't make is `InvalidRequest`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cursorOf = (token: string | undefined): Effect.Effect<Cursor | undefined, InvalidRequest> =>
  token === undefined
    ? Effect.succeed(undefined)
    : Schema.decodeUnknownEffect(PageToken)(token).pipe(
      Effect.map(([at, key]) => ({ at, key })),
      Effect.mapError(() => new InvalidRequest({ field: "pageToken", problem: "invalid" }))
    )

/**
 * Rows strictly before `cursor` in `(at, key)` order, or every row without one.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const before = (at: SQL | SQL.Aliased | unknown, key: SQL | unknown, cursor: Cursor | undefined) =>
  cursor === undefined
    ? undefined
    : sql`(${at}, ${key}) < (${new Date(cursor.at).toISOString()}::timestamptz, ${cursor.key}::text)`

/**
 * A page of `items` from rows fetched one past the page size: the first `size`, and the token of the next page when
 * there was one more.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pageOf = <Row, Item>(
  rows: ReadonlyArray<Row>,
  size: number,
  cursor: (row: Row) => Cursor,
  items: (rows: ReadonlyArray<Row>) => ReadonlyArray<Item>
) => {
  const page = rows.slice(0, size)
  const last = page[page.length - 1]
  const nextPageToken = rows.length > size && last !== undefined
    ? Schema.encodeSync(PageToken)([cursor(last).at, cursor(last).key])
    : null
  return { items: items(page), nextPageToken }
}
