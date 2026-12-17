/**
 * Present the same grant terms in the list, inspector and revocation dialog.
 * @stability unstable
 * @since 0.0.1
 */
import { display, type Entry } from "../../../lib/records.ts"

function scope(row: Entry) {
  if (row.resource === "drop") return "Upload only"
  if (row.resource === "collection") return "Current collection"
  return row.live ? "Live" : "Fixed revision"
}

function recipient(row: Entry) {
  if (row.audience === "guest") return "Guest " + row.guest
  if (row.audience === "public") return row.indexed ? "Public and indexed" : "Public"
  return row.passphraseRequired ? "Link with passphrase" : "Anyone with the link"
}

/** @internal */
export function shareTerms(row: Entry) {
  return { scope: scope(row), access: display("actions", row.actions), recipient: recipient(row) }
}
