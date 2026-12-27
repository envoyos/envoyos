/**
 * Access rows as the server sends them, and the states the screens derive from them.
 * @stability unstable
 * @since 0.0.1
 */
import type {
  AccessAudit,
  AccessCredential,
  AccessDevice,
  AccessGuest,
  AccessSession,
  AccessShare
} from "@envoyos/api/Access"
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"

import { humanize } from "../../../lib/humanize.ts"

/**
 * A browser the owner is signed in with.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Session = typeof AccessSession.Type

/**
 * A paired client.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Device = typeof AccessDevice.Type

/**
 * A guest invitation.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Guest = typeof AccessGuest.Type

/**
 * A saved credential's metadata.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Credential = typeof AccessCredential.Type

/**
 * A share grant.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Share = typeof AccessShare.Type

/**
 * An identity audit record.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AuditRecord = typeof AccessAudit.Type

/**
 * Where an invitation stands now. An unclaimed invitation past its accept-by time and a grant past its end are both
 * expired.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function guestState(guest: Guest, now: number) {
  if (guest.revoked) return "Revoked"
  if (guest.guest === null && guest.redeemUntil <= now) return "Expired"
  if (guest.expires < now) return "Expired"
  if (!guest.confirmed) return guest.guest === null ? "Pending" : "Awaiting approval"

  return "Active"
}

/**
 * Whether the access never ends.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function isOngoing(expires: number) {
  return expires === ongoingAccess
}

const reviewAfter = 90 * 86400000

/**
 * Ongoing guest access older than 90 days, which the owner should check is still needed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function needsReview(guest: Guest, now: number) {
  return guestState(guest, now) === "Active" && isOngoing(guest.expires) && guest.createdAt !== null &&
    guest.createdAt <= now - reviewAfter
}

/**
 * A device's access state, or `""` while it works. A device the owner approved that has not collected its token yet
 * has no expiry, and it disappears if it never connects.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function deviceState(device: Device, now: number) {
  if (device.revoked) return "Removed"
  if (device.expires === null) return "Not connected yet"
  if (device.expires < now) return "Expired"

  return ""
}

const deviceKinds = new Map([["app", "Browser extension"], ["terminal", "Command line"]])

/**
 * What kind of client a device is, in the owner's words. An installed app's client is its browser extension.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function deviceKind(device: Device) {
  return deviceKinds.get(device.kind) ?? humanize(device.kind)
}

/**
 * The browser a session runs in, such as "Chrome on Mac".
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function sessionName(session: Session) {
  return session.browser ?? "Unknown browser"
}
