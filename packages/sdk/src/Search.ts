/**
 * Fields an installation may offer for owner search, and the links between records that answer "what links here".
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { localId, Pin, Reference, resourceName } from "./Resource.ts"

/**
 * A link from a projected record to a record in any app. `relation` names the field that holds it, such as `attachment`.
 * Storing a link grants the target app nothing: it sees the source only through `links.read`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Link = Schema.Struct({ relation: resourceName, target: Reference })

/**
 * Local routes cannot redirect to another origin. Deletions retain only a revision marker. A revision replaces every
 * link of the earlier one, so a link left out is removed. Links are stored even without `search.content`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Projection = Schema.Struct({
  kind: Pin.fields.kind,
  id: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,255}$/)),
  revision: Pin.fields.revision,
  title: Schema.String.check(Schema.isMaxLength(1024)),
  text: Schema.String.check(Schema.isMaxLength(65536)),
  path: Schema.String.check(
    Schema.isPattern(/^\/(?:[a-zA-Z0-9_-]\/?)*(?:[?#][a-zA-Z0-9_.=&-]+)?$/),
    Schema.isMaxLength(512)
  ),
  deleted: Schema.Boolean,
  links: Schema.optionalKey(Schema.Array(Link).check(Schema.isMaxLength(256)))
})

/**
 * An opaque position in a backlink page. Send back the `cursor` of the previous page unchanged.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BacklinkCursor = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(1024))

/**
 * Asks for the records that link to one of the caller's own records. The resource of the `links.read` call is the
 * record's kind. `limit` defaults to 50.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BacklinkQuery = Schema.Struct({
  id: localId,
  cursor: Schema.optionalKey(BacklinkCursor),
  limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })))
})

/**
 * One record that links to the target, with its current search title.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Backlink = Schema.Struct({ source: Reference, relation: resourceName, title: Schema.String })

/**
 * A page of backlinks, ordered by source app, kind, id and relation. `cursor` is absent on the last page.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BacklinkPage = Schema.Struct({
  items: Schema.Array(Backlink),
  cursor: Schema.optionalKey(BacklinkCursor)
})
