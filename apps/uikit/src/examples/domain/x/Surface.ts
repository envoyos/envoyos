/**
 * Where on X a post was served: which feed or page.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * The feeds and pages tide reads posts from.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Surface = Schema.Literals([
  "forYou",
  "following",
  "post",
  "profile",
  "search",
  "bookmarks",
  "notifications",
  "explore",
  "list",
  "other"
]).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/x/Surface/Surface" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type Surface = typeof Surface.Type
