/**
 * How the access lists and records show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import {
  IllustrationAudit,
  IllustrationInvites,
  IllustrationSecrets,
  IllustrationSessions
} from "@envoyos/ui/illustrations/identity"
import { IllustrationSharing } from "@envoyos/ui/illustrations/library"
import { IllustrationAccess } from "@envoyos/ui/illustrations/workspace"

import { standardColumns } from "../../../components/columns.tsx"
import { type Listing, opens, type RecordView } from "../../../lib/listing.ts"
import { DeviceKind } from "../components/DeviceMark.tsx"
import type { AuditRecord, Credential, Device, Guest, Session, Share } from "./access.ts"
import { auditName } from "./auditName.ts"

/**
 * The audit list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const auditList: Listing<AuditRecord> = {
  columns: standardColumns<AuditRecord>([
    "status",
    "at",
    "trace",
    "audience",
    "limit",
    "target"
  ]),
  name: auditName,
  link: opens("audit"),
  empty: {
    artwork: IllustrationAudit,
    title: "No audit entries yet",
    guidance: "Changes to workspace access and settings appear here."
  }
}

/**
 * Who did what, when, and for share records the terms granted. Nothing else reaches the properties view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const auditRecord: RecordView<AuditRecord> = {
  name: auditName,
  layout: "compact",
  properties: [
    "action",
    "decision",
    "at",
    "actor",
    "target",
    "trace",
    "audience",
    "resource",
    "resourceName",
    "resourceId",
    "actions",
    "grantExpires"
  ]
}

/**
 * The share list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const shareList: Listing<Share> = {
  columns: standardColumns<Share>([
    "status",
    "app",
    "expires",
    "audience",
    "limit"
  ]),
  link: opens("shares"),
  empty: {
    artwork: IllustrationSharing,
    title: "Nothing shared yet",
    guidance: "Create a share in an app to manage its expiry and access here."
  }
}

/**
 * Terms and identifiers only. Share rows carry no secrets, and the view keeps it that way for new fields too.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const shareRecord: RecordView<Share> = {
  properties: [
    "app",
    "resourceName",
    "resourceId",
    "publishedRevision",
    "actions",
    "uses",
    "limit",
    "maxFiles",
    "maxBytes",
    "createdAt",
    "expires"
  ]
}

/**
 * The guest list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const guestList: Listing<Guest> = {
  columns: standardColumns<Guest>([
    "status",
    "app",
    "role",
    "expires",
    "revision"
  ]),
  keywords: (row) => [row.role, row.guest, row.workspace],
  empty: { artwork: IllustrationInvites, guidance: "Invite a guest from an application to grant access." }
}

/**
 * The session list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const sessionList: Listing<Session> = {
  columns: standardColumns<Session>([
    "status",
    "kind",
    "expires"
  ]),
  empty: { artwork: IllustrationSessions }
}

/**
 * The device list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deviceList: Listing<Device> = {
  columns: standardColumns<Device>([
    "status",
    "app",
    "kind",
    "expires",
    "lastUse"
  ]),
  link: opens("devices"),
  empty: {
    artwork: IllustrationAccess,
    guidance: "Paired clients appear here. You can revoke their access at any time."
  }
}

/**
 * The device record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deviceRecord: RecordView<Device> = { Mark: DeviceKind, properties: false }

/**
 * The credential list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const credentialList: Listing<Credential> = {
  columns: standardColumns<Credential>([
    "status",
    "dependents",
    "rotatedAt",
    "version",
    "service",
    "purpose"
  ]),
  keywords: (row) => [row.purpose, row.dependents],
  empty: { artwork: IllustrationSecrets, guidance: "Saved API keys and other credentials appear here." }
}
