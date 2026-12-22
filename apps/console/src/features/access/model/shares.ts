/**
 * Present the same grant terms in the list, inspector and revocation dialog.
 * @stability unstable
 * @since 0.0.1
 */
import type { Format } from "@envoyos/ui/format"

import { display } from "../../../lib/displayValue.ts"
import type { Share } from "./access.ts"

function scope(share: Share) {
  if (share.resource === "drop") return "Upload only"
  if (share.resource === "collection") return "Current collection"

  return share.live ? "Live" : "Fixed revision"
}

function recipient(share: Share) {
  if (share.audience === "guest") return "Guest " + share.guest
  if (share.audience === "public") return share.indexed ? "Public and indexed" : "Public"

  return share.passphraseRequired ? "Link with passphrase" : "Anyone with the link"
}

/**
 * The scope, actions and recipient of a share, worded the same everywhere it shows.
 * @internal
 */
export function shareTerms(share: Share, format: Format) {
  return { scope: scope(share), access: display("actions", share.actions, format), recipient: recipient(share) }
}
