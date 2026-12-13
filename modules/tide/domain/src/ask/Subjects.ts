/**
 * What Ask is about, read from what the owner gives it.
 *
 * @since 0.0.1
 */
import * as Option from "effect/Option"
import type { XPostId } from "../Ids.ts"

const STATUS =
  /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:[A-Za-z0-9_]{1,15}|i\/web)\/status(?:es)?\/([0-9]{1,20})(?:[/?#]|$)/i

/**
 * The post id a link to a post on X names: `x.com` and `twitter.com` status links (also `mobile.` and `www.`, and
 * `/i/web/status/`), with or without a query string. Nothing for a profile, any other page or another site.
 *
 * **Example** (A status link)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as Option from "effect/Option"
 * import { postIdOfLink } from "@envoyos/tide-domain/ask/Subjects"
 *
 * assert.deepStrictEqual(postIdOfLink("https://x.com/sample123/status/1867?s=20"), Option.some("1867"))
 * ```
 *
 * @stability unstable
 * @category parsing
 * @since 0.0.1
 */
export const postIdOfLink = (link: string): Option.Option<XPostId> => {
  const id = STATUS.exec(link.trim())?.[1]
  return id === undefined ? Option.none() : Option.some(id as XPostId)
}
