/**
 * The access slice: the owner's sessions, paired devices, guest invitations, saved credentials, shares and the
 * identity audit log. Guests come from `cast.access.guests`; the rest are generated to the cast's counts. Every list is
 * newest first, as the server pages them.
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
import { GuestId } from "@envoyos/sdk/Identifiers"

import type { Cast } from "../cast.ts"
import { previewId } from "../ids.ts"

/**
 * The access slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AccessSlice {
  readonly sessions: ReadonlyArray<typeof AccessSession.Type>
  readonly devices: ReadonlyArray<typeof AccessDevice.Type>
  readonly guests: ReadonlyArray<typeof AccessGuest.Type>
  readonly credentials: ReadonlyArray<typeof AccessCredential.Type>
  readonly shares: ReadonlyArray<typeof AccessShare.Type>
  readonly audit: ReadonlyArray<typeof AccessAudit.Type>
}

const minute = 60_000
const day = 86_400_000

// Where the owner is signed in, and how long ago they last used each one.
const browsers = [
  ["Chrome on Mac", 0],
  ["Safari on iPhone", 40 * minute],
  ["Safari on iPad", 3 * day],
  [null, 19 * day]
] as const

const deviceKinds = [
  ["MacBook", "terminal", ["inspect"]],
  ["Phone", "browser", ["notifications.receive"]],
  ["Living room tablet", "browser", ["home.read"]],
  ["Browser extension", "app", []]
] as const

// The scopes an installed app's browser extension holds, as its manifest labels them.
const extensionScopes = [
  { name: "clips.write", label: "Save pages you clip", risk: "write" },
  { name: "library.read", label: "Read your saved pages", risk: "read" }
] as const

const shareKinds = [
  { name: "Project notes", resource: "document", audience: "link", actions: ["preview", "comment"] },
  { name: "Family album", resource: "file", audience: "guest", actions: ["preview", "download"] },
  { name: "Collect photos", resource: "drop", audience: "link", actions: ["upload"] }
] as const

const services = [
  ["Google", "OAuth", ["Tide inbox", "Personal mail"]],
  ["GitHub", "Personal token", ["Library import"]],
  ["Telegram", "Bot token", ["Notifications"]]
] as const

/**
 * A share of `name` in `app`, created at `created`. The panel's Create a share builds one with it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeShare = (options: {
  readonly id: string
  readonly index: number
  readonly app: string
  readonly guest: GuestId | null
  readonly created: number
}): typeof AccessShare.Type => {
  const kind = shareKinds[options.index % shareKinds.length]
  const audience = kind.audience === "guest" && options.guest === null ? "link" : kind.audience

  return {
    id: options.id,
    name: kind.name + (options.index >= shareKinds.length ? " " + (options.index + 1) : ""),
    app: options.app,
    audience,
    guest: audience === "guest" ? options.guest : null,
    resource: kind.resource,
    resourceName: kind.name,
    resourceId: previewId("resource", 100_000 + options.index),
    actions: kind.actions,
    live: kind.resource === "file",
    publishedRevision: kind.resource === "document" ? "7d361c290cb3" : null,
    indexed: false,
    passphraseRequired: kind.resource === "document",
    limit: kind.resource === "document" ? 3 : null,
    maxFiles: kind.resource === "drop" ? 12 : null,
    maxBytes: kind.resource === "drop" ? 52_428_800 : null,
    installationRevision: 1,
    createdAt: options.created,
    uses: kind.resource === "document" ? 3 : 0,
    expires: options.created + 7 * day,
    revoked: null,
    status: kind.resource === "document" && options.index === 0 ? "Limit reached" : "Active"
  }
}

/**
 * Build the access slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const access = (cast: Cast, now: number): AccessSlice => {
  const apps = cast.platform.apps.map((app) => app.slug)
  const appAt = (index: number) => apps[index % Math.max(apps.length, 1)] ?? "system"
  const { guests } = cast.access

  return {
    sessions: browsers.slice(0, cast.access.devices ? browsers.length : 1).map(([browser, idle], index) => ({
      id: previewId("session", index),
      browser,
      current: index === 0,
      verified: now - idle - (index ? 2 * day : minute),
      lastUse: now - idle,
      expires: now - idle + 90 * day
    })),
    devices: Array.from({ length: cast.access.devices }, (_, index) => {
      const [name, kind, actions] = deviceKinds[index % deviceKinds.length]

      return {
        id: previewId("device", index),
        name: name + (index >= deviceKinds.length ? " " + (index + 1) : ""),
        kind,
        app: kind === "terminal" ? "system" : appAt(index),
        actions,
        scopes: kind === "app" ? extensionScopes : [],
        expires: index === 2 ? null : now + (7 + index) * day,
        lastUse: index === 2 ? null : now - (index * 25 + 1) * minute,
        revoked: false
      }
    }),
    guests: [
      ...guests.map((guest, index) => ({
        id: previewId("invitation", index),
        name: guest.name,
        app: appAt(index),
        demo: false,
        role: index === 0 ? "contributor" : "reader",
        workspace: "family",
        actions: index === 0 ? ["notes.read", "notes.write"] : ["files.read"],
        revision: 1,
        redeemUntil: now - 99 * day,
        createdAt: now - (100 + index) * day,
        guest: GuestId.make(guest.id),
        expires: ongoingAccess,
        confirmed: true,
        revoked: false
      })),
      // One claimed invitation still waits for the owner, and one demo invitation is unclaimed.
      ...guests.length === 0 ? [] : [
        {
          id: previewId("invitation", 1_000),
          name: "Demo reviewer",
          app: appAt(1),
          demo: true,
          role: "reader",
          workspace: "demo",
          actions: [],
          revision: 1,
          redeemUntil: now + day,
          createdAt: now - 2 * day,
          guest: GuestId.make(previewId("guest", 1_000)),
          expires: now + day,
          confirmed: false,
          revoked: false
        },
        {
          id: previewId("invitation", 1_001),
          name: "New family member",
          app: appAt(0),
          demo: false,
          role: "reader",
          workspace: "family",
          actions: ["files.read"],
          revision: 1,
          redeemUntil: now + 2 * day,
          createdAt: now - 3 * 3_600_000,
          guest: null,
          expires: now + 30 * day,
          confirmed: false,
          revoked: false
        }
      ]
    ],
    credentials: cast.platform.apps.length === 0 ? [] : services.map(([service, purpose, dependents], index) => ({
      id: previewId("credential", index),
      service,
      purpose,
      createdAt: now - (20 + index * 10) * day,
      rotatedAt: index === 0 ? now - 2 * day : null,
      lastUsedAt: now - (index * 40 + 8) * minute,
      version: index === 0 ? "2" : "1",
      suspended: false,
      dependents
    })),
    shares: Array.from({ length: cast.access.shares }, (_, index) =>
      makeShare({
        id: previewId("share", index),
        index,
        app: appAt(index),
        guest: guests[0] ? GuestId.make(guests[0].id) : null,
        created: now - (index + 1) * day
      })),
    audit: Array.from({ length: cast.access.audit }, (_, index) => {
      const base = {
        id: previewId("audit", index),
        decision: index % 11 === 5 ? "deny" : "allow",
        at: now - (index * 17 + 33) * minute,
        trace: previewId("audit", index).replaceAll("-", "")
      }
      // Each share was created once; the remaining slots record sign-ins.
      const share = (index - 1) / 3
      if (index % 3 !== 1 || share >= cast.access.shares) {
        return { ...base, action: index % 3 === 0 ? "device.approve" : "login" }
      }

      return {
        ...base,
        action: "share.create",
        actor: "owner",
        target: previewId("share", share),
        audience: "link" as const,
        resource: "document" as const,
        resourceId: previewId("resource", 100_000),
        resourceName: shareKinds[share % shareKinds.length].name,
        actions: ["preview" as const, "comment" as const],
        grantExpires: now + day
      }
    })
  }
}
