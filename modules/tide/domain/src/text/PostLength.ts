/**
 * How long a post is as X counts it, and how long it may be: 280 characters for an account without Premium, 25,000
 * with it. A link counts as 23 characters whatever its length (X wraps every link in t.co); everything else counts
 * one a character.
 *
 * @since 0.0.1
 */

/**
 * The longest post an account without Premium can make.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const POST_LIMIT = 280

/**
 * The longest post an account with Premium can make.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const PREMIUM_POST_LIMIT = 25_000

/** What X counts a link as, wrapped in t.co. */
const LINK_LENGTH = 23

const LINK = /https?:\/\/\S+/g

/**
 * The length of `text` as X counts it.
 *
 * **Example** (A link counts as 23)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { postLength } from "@envoyos/tide-domain/text/PostLength"
 *
 * assert.strictEqual(postLength("Read this: https://example.com/a/very/long/path/to/an/article"), 34)
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const postLength = (text: string): number => {
  const links = text.match(LINK) ?? []
  return [...text.replace(LINK, "")].length + links.length * LINK_LENGTH
}

/**
 * The longest post an account can make: {@link PREMIUM_POST_LIMIT} with Premium, {@link POST_LIMIT} otherwise.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const postLimit = (premium: boolean): number => premium ? PREMIUM_POST_LIMIT : POST_LIMIT
