/**
 * How the access screens list their records and show one open record.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { ClockIcon, FileTextIcon, FolderIcon, UploadIcon } from "@envoyos/ui/icons"
import { IllustrationAudit, IllustrationInvites, IllustrationSecrets } from "@envoyos/ui/illustrations/identity"
import { IllustrationSharing } from "@envoyos/ui/illustrations/library"
import { IllustrationAccess } from "@envoyos/ui/illustrations/workspace"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import type { ReactNode } from "react"

import { field, standardColumns } from "../../../components/columns.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import type { Column } from "../../../lib/collection.ts"
import { humanize } from "../../../lib/humanize.ts"
import { type Listing, opens, type RecordView } from "../../../lib/listing.ts"
import {
  type AuditRecord,
  type Credential,
  type Device,
  deviceKind,
  deviceState,
  type Guest,
  guestState,
  isOngoing,
  needsReview,
  type Share
} from "../model/access.ts"
import { auditName } from "../model/auditName.ts"
import { recipient, visits } from "../model/shares.ts"
import { DeviceMenu, ShareMenu } from "./AccessActions.tsx"
import { DeviceIcon, DeviceKind } from "./DeviceMark.tsx"
import { GuestRowActions } from "./GuestMenu.tsx"
import { GuestName } from "./GuestName.tsx"

// The access state is worked out from several fields, so these lists replace the shared status column.
function status<Row>(value: (row: Row) => string): Column<Row> {
  return { id: "status", label: "Status", value, render: (row) => <StatusValue name={value(row)} /> }
}

function Named({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5 text-[13px] font-medium">
      <span className="grid size-5 shrink-0 place-items-center text-icon">{icon}</span>
      <span className="truncate">{children}</span>
    </span>
  )
}

/**
 * The audit log's columns.
 * @internal
 */
export const auditList: Listing<AuditRecord> = {
  columns: [
    field("resourceName", "Item"),
    ...standardColumns<AuditRecord>(["at", "status", "audience", "limit", "target", "trace"])
  ],
  heading: "Action",
  hidden: ["audience", "limit", "target"],
  name: auditName,
  link: opens("audit"),
  empty: {
    artwork: IllustrationAudit,
    title: "Nothing recorded yet",
    guidance: "Sign-ins and changes to access and settings appear here."
  }
}

/**
 * The open audit record. Its screen draws the details itself.
 * @internal
 */
export const auditRecord: RecordView<AuditRecord> = {
  name: auditName,
  properties: false
}

const shareIcons = { drop: UploadIcon, document: FileTextIcon } as const

/**
 * The share list's columns.
 * @internal
 */
export const shareList: Listing<Share> = {
  columns: [
    ...standardColumns<Share>(["app"]),
    { id: "audience", label: "Shared with", value: recipient },
    {
      id: "access",
      label: "Can",
      value: (row) => row.actions.join(", "),
      format: (value) => humanize(String(value))
    },
    { id: "visits", label: "Visits", group: false, value: visits, sort: (row) => row.uses },
    field("expires", "Ends"),
    ...standardColumns<Share>(["status"])
  ],
  hidden: ["access"],
  link: opens("shares"),
  Label: ({ row }) => {
    const Icon = shareIcons[row.resource as keyof typeof shareIcons] ?? FolderIcon

    return <Named icon={<Icon size={16} />}>{row.name}</Named>
  },
  actions: (row) => <ShareMenu share={row} />,
  empty: {
    artwork: IllustrationSharing,
    title: "Nothing shared yet",
    guidance: "Share an item from an app and it appears here."
  }
}

/**
 * The open share. Its screen draws the details itself.
 * @internal
 */
export const shareRecord: RecordView<Share> = { properties: false }

/**
 * The member list's columns.
 * @internal
 */
export const guestList: Listing<Guest> = {
  columns: [
    {
      ...field("app", "Application"),
      value: (row) => row.app,
      render: (row) => row.app === "*" ? "All apps" : <AppLabel app={row.app} />
    },
    ...standardColumns<Guest>(["role"]),
    {
      id: "expires",
      label: "Access ends",
      value: (row) => row.guest === null ? row.redeemUntil : row.expires,
      render: (row, caption) => {
        if (row.guest === null) return "Accept by " + caption
        if (!isOngoing(row.expires)) return caption

        return needsReview(row, Date.now()) ?
          (
            <span className="inline-flex items-center gap-1.5 text-warning-fg">
              <ClockIcon size={14} />
              Ongoing for 90+ days
            </span>
          ) :
          "Ongoing"
      }
    },
    status((row) => guestState(row, Date.now()))
  ],
  Label: ({ row }) => <GuestName guest={row} />,
  actions: (row) => <GuestRowActions guest={row} />,
  keywords: (row) => [row.role, row.guest, row.workspace],
  empty: {
    artwork: IllustrationInvites,
    title: "Only you so far",
    guidance: "Invite someone to use one of your apps."
  }
}

/**
 * The paired device list's columns.
 * @internal
 */
export const deviceList: Listing<Device> = {
  columns: [
    { id: "kind", label: "Type", value: deviceKind },
    ...standardColumns<Device>(["app"]),
    { ...field("lastUse", "Last used"), format: undefined },
    field("expires", "Access ends"),
    status((row) => deviceState(row, Date.now()) || "Active")
  ],
  link: opens("devices"),
  Label: ({ row }) => <Named icon={<DeviceIcon kind={row.kind} />}>{row.name}</Named>,
  actions: (row) => <DeviceMenu device={row} />,
  empty: {
    artwork: IllustrationAccess,
    title: "No paired devices yet",
    guidance: "Browser extensions, terminals and workers you approve appear here."
  }
}

/**
 * The open device, whose detail route renders its own body.
 * @internal
 */
export const deviceRecord: RecordView<Device> = { Mark: DeviceKind, properties: false }

/**
 * The credential list's columns.
 * @internal
 */
export const credentialList: Listing<Credential> = {
  columns: [
    { id: "purpose", label: "Type", value: (row) => row.purpose === "OAuth" ? "OAuth" : humanize(row.purpose) },
    { id: "dependents", label: "Used by", value: (row) => row.dependents.join(", ") },
    field("lastUsedAt", "Last used"),
    field("rotatedAt", "Changed"),
    field("createdAt", "Created"),
    ...standardColumns<Credential>(["version"]),
    status((row) => row.suspended ? "Suspended" : "Active")
  ],
  hidden: ["createdAt", "version"],
  heading: "Service",
  Label: ({ row }) => <Named icon={<ProviderMark provider={row.service} />}>{row.service}</Named>,
  keywords: (row) => [row.purpose, row.dependents],
  empty: {
    artwork: IllustrationSecrets,
    title: "No saved credentials yet",
    guidance: "Keys and sign-ins you add with a connection are encrypted and listed here.",
    action: { label: "Connect an account", page: "accounts" }
  }
}
