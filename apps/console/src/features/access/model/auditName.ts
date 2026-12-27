/**
 * Audit actions in words.
 * @stability unstable
 * @since 0.0.1
 */
import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"

const auditNames = new Map([
  ["login", "Signed in"],
  ["passkey.login", "Signed in with a passkey"],
  ["logout", "Signed out"],
  ["terminate", "Signed a device out"],
  ["passkey-remove", "Passkey removed"],
  ["recovery.codes", "Recovery codes replaced"],
  ["share.create", "Share created"],
  ["share.publish", "Public share created"],
  ["share.redeem", "Share opened"],
  ["share.revoke", "Sharing stopped"],
  ["share.unpublish", "Public sharing stopped"],
  ["device.approve", "Device approved"],
  ["device.revoke", "Device removed"],
  ["device.rotate", "Device key replaced"],
  ["invitation.create", "Member invited"],
  ["invitation.claim", "Invitation opened"],
  ["invitation.confirm", "Member approved"],
  ["invitation.narrow", "Member permissions reduced"],
  ["invitation.cancel", "Member access removed"],
  ["guest.disable", "Member removed from every app"],
  ["credential.store", "Credential saved"],
  ["credential.replace", "Credential replaced"],
  ["credential.rotate", "Credential encrypted again"],
  ["credential.use", "Credential used"],
  ["ai.configure", "AI settings changed"],
  ["ai.budget", "AI budget changed"],
  ["ai.budget.remove", "AI budget removed"],
  ["ai.blocked", "AI request blocked"],
  ["setting.write", "Setting changed"],
  ["setting.reset", "Setting reset"],
  ["configuration.runtime", "Request limits changed"],
  ["configuration.services", "Service settings changed"],
  ["connection.disconnect", "Account disconnected"],
  ["notification.register", "Notification channel added"],
  ["notification.verify", "Notification channel confirmed"],
  ["notification.disable", "Notification channel removed"],
  ["storage.quota.changed", "Storage limit changed"]
])

/**
 * An audit entry's action, such as "Share created" for `share.create`.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function auditName(row: DisplayRecord) {
  const value = title(row)
  if (row.title || row.label || value === row.app || value === row.id) return value

  return auditNames.get(value) ?? humanize(value)
}
