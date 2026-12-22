/**
 * Fields an installation may offer for owner search.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { Reference } from "./Resource.ts"

/**
 * Local routes cannot redirect to another origin. Deletions retain only a revision marker.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Projection = Schema.Struct({
  kind: Reference.fields.kind,
  id: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,255}$/)),
  revision: Reference.fields.revision,
  title: Schema.String.check(Schema.isMaxLength(1024)),
  text: Schema.String.check(Schema.isMaxLength(65536)),
  path: Schema.String.check(
    Schema.isPattern(/^\/(?:[a-zA-Z0-9_-]\/?)*(?:[?#][a-zA-Z0-9_.=&-]+)?$/),
    Schema.isMaxLength(512)
  ),
  deleted: Schema.Boolean
})
