/**
 * Labels, receipts and availability of the owner's access changes. The server checks every change again.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import { type Device, type Guest, guestState, type Session, type Share } from "./access.ts"

/**
 * Changes to a guest invitation, in menu order.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const guestActions = {
  confirm: {
    label: "Approve",
    receipt: "Member approved",
    danger: false,
    available: (guest) => !guest.revoked && !guest.confirmed && guest.guest !== null && guest.expires > Date.now()
  },
  narrow: {
    label: "Reduce permissions",
    receipt: "Permissions reduced",
    danger: true,
    available: (guest) =>
      !guest.revoked && guest.confirmed && guestState(guest, Date.now()) === "Active" && guest.actions.length > 1
  },
  reset: {
    label: "Reset sample data",
    receipt: "Sample data reset",
    danger: true,
    available: (guest) => !guest.revoked && guest.demo
  },
  disable: {
    label: "Remove from every app",
    receipt: "Member removed from every app",
    danger: true,
    available: (guest) => !guest.revoked && guest.confirmed && guest.guest !== null
  },
  cancel: {
    label: "Remove access",
    receipt: "Access removed",
    danger: true,
    available: (guest) => !guest.revoked
  }
} satisfies Record<string, RecordAction<Guest>>

/**
 * A change to a guest invitation, named as the server names it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type GuestAction = keyof typeof guestActions

/**
 * Changes to a paired device.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deviceActions = {
  revoke: {
    label: "Remove device",
    receipt: "Device removed",
    danger: true,
    available: (device) => !device.revoked
  }
} satisfies Record<string, RecordAction<Device>>

/**
 * Changes to a share grant.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const shareActions = {
  unpublish: {
    label: "Stop sharing",
    receipt: "Sharing stopped",
    danger: true,
    available: (share) => share.status !== "Revoked" && share.status !== "Expired"
  }
} satisfies Record<string, RecordAction<Share>>

/**
 * Changes to a signed-in browser.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const sessionActions = {
  signOut: { label: "Sign out", receipt: "Signed out", danger: true, available: () => true }
} satisfies Record<string, RecordAction<Session>>
