/**
 * How a share's terms read in the list and on its page.
 * @stability unstable
 * @since 0.0.1
 */
import type { Share } from "./access.ts"

/**
 * What someone who opens the share sees: the item as it was, or as it is now.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function contents(share: Share) {
  if (share.resource === "drop") return "Upload only"
  if (share.resource === "collection") return "Everything in it, now and later"

  return share.live ? "The latest version" : "The version you shared"
}

/**
 * Who can open the share.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function recipient(share: Share) {
  if (share.audience === "guest") return "One member"
  if (share.audience === "public") return share.indexed ? "Everyone, and search engines" : "Everyone"

  return share.passphraseRequired ? "Link with passphrase" : "Anyone with the link"
}

/**
 * How often the share was opened, out of its limit when it has one.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function visits(share: Share) {
  return share.limit === null ? String(share.uses) : `${share.uses} of ${share.limit}`
}
