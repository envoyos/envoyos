/**
 * How the connection lists show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { IllustrationPermissions } from "@envoyos/ui/illustrations/identity"
import { IllustrationRouting } from "@envoyos/ui/illustrations/infrastructure"
import { IllustrationActivity, IllustrationConnections } from "@envoyos/ui/illustrations/workspace"

import { standardColumns } from "../../../components/columns.tsx"
import type { Listing, RecordView } from "../../../lib/listing.ts"
import { opens } from "../../../lib/listing.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { AccountMark } from "../components/AccountMark.tsx"
import { AccountName, UsedBy } from "../components/RecordCells.tsx"
import type { accountRow } from "./account.ts"
import type { bindingRow } from "./binding.ts"
import type { executionRow, operationRow } from "./toolOperation.ts"
import type { webhookRow } from "./webhook.ts"

/**
 * An account as its list shows it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccountRow = ReturnType<typeof accountRow>

/**
 * A grant as its list shows it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BindingRow = ReturnType<typeof bindingRow>

/**
 * An operation as its list shows it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OperationRow = ReturnType<typeof operationRow>

/**
 * A request as its list shows it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ExecutionRow = ReturnType<typeof executionRow>

/**
 * A webhook as its list shows it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type WebhookRow = ReturnType<typeof webhookRow>

/**
 * The account list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const accountList: Listing<AccountRow> = {
  columns: [
    ...standardColumns<AccountRow>(["status"]),
    {
      id: "usedBy",
      label: "Used by",
      value: (row) => row.usedBy,
      render: (row) => <UsedBy apps={row.apps} names={row.usedBy} />
    },
    ...standardColumns<AccountRow>(["lastUse", "accountProvider", "environment"])
  ],
  hidden: ["accountProvider", "environment"],
  heading: "Account",
  link: opens("accounts"),
  Label: ({ row }) => <AccountName provider={row.provider}>{row.label}</AccountName>,
  keywords: (row) => [providerLabel("account", row.provider), row.usedBy],
  empty: {
    artwork: IllustrationConnections,
    title: "No accounts yet",
    guidance: "Connect GitHub, Google or another service so your apps can use it."
  }
}

/**
 * The account record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const accountRecord: RecordView<AccountRow> = {
  name: (row) => row.label,
  Mark: ({ row }) => <AccountMark provider={row.provider} large />,
  properties: false,
  History: false
}

/**
 * The app access list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const bindingList: Listing<BindingRow> = {
  columns: [
    ...standardColumns<BindingRow>(["status"]),
    {
      id: "connectedTo",
      label: "Account",
      value: (row) => row.connectedTo,
      render: (row) => <AccountName provider={row.provider}>{row.connectedTo}</AccountName>
    },
    { id: "reaches", label: "Where", value: (row) => row.reaches },
    { id: "access", label: "Can", value: (row) => row.access },
    ...standardColumns<BindingRow>(["expires", "accountProvider", "environment"]),
    { id: "slot", label: "Name in the app", value: (row) => row.slot }
  ],
  hidden: ["expires", "accountProvider", "environment", "slot"],
  heading: "App",
  link: opens("bindings"),
  Label: ({ row }) => <AppLabel app={row.app} />,
  keywords: (row) => [row.slot, row.connectedTo, row.reaches],
  empty: {
    artwork: IllustrationPermissions,
    title: "No app uses an account yet",
    guidance: "Choose which apps can use your accounts, and what they can do."
  }
}

/**
 * The app access record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const bindingRecord: RecordView<BindingRow> = {
  name: (row) => row.name + " and " + row.connectedTo,
  Mark: ({ row }) => <AccountMark provider={row.provider} large />,
  properties: false,
  History: false
}

/**
 * Everything connected accounts can do.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operationList: Listing<OperationRow> = {
  columns: [
    {
      id: "service",
      label: "Service",
      value: (row) => row.service,
      render: (row) => <AccountName provider={row.provider}>{row.service}</AccountName>
    },
    { id: "effect", label: "Effect", value: (row) => row.effect },
    { id: "access", label: "Before it runs", value: (row) => row.access },
    { id: "where", label: "Where", value: (row) => row.where }
  ],
  hidden: ["where"],
  heading: "Tool",
  title: (row) => row.description || row.name,
  keywords: (row) => [row.name, row.service],
  empty: {
    artwork: IllustrationConnections,
    title: "No tools yet",
    guidance: "Tools are what your apps can do in a connected service."
  }
}

/**
 * The request list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const executionList: Listing<ExecutionRow> = {
  columns: [
    ...standardColumns<ExecutionRow>(["status", "app"]),
    { id: "source", label: "Asked by", value: (row) => row.source },
    { id: "connectedTo", label: "Account", value: (row) => row.connectedTo },
    ...standardColumns<ExecutionRow>(["started"])
  ],
  hidden: ["connectedTo"],
  heading: "Request",
  link: opens("executions"),
  keywords: (row) => [row.operation, row.connectedTo],
  empty: {
    artwork: IllustrationActivity,
    title: "No requests yet",
    guidance: "What your apps do in connected services shows here."
  }
}

/**
 * The request record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const executionRecord: RecordView<ExecutionRow> = {
  name: (row) => row.name,
  properties: false,
  History: false
}

/**
 * The webhook list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const webhookList: Listing<WebhookRow> = {
  columns: [
    ...standardColumns<WebhookRow>(["status"]),
    { id: "direction", label: "Direction", value: (row) => row.direction },
    {
      id: "with",
      label: "For",
      value: (row) => row.party,
      render: (row) =>
        row.app
          ? <AppLabel app={row.app} />
          : row.provider
          ? <AccountName provider={row.provider}>{row.party}</AccountName>
          : undefined
    },
    { id: "events", label: "Events", value: (row) => row.events.join(", ") }
  ],
  heading: "Webhook",
  link: opens("webhooks"),
  keywords: (row) => [row.party, row.destination, ...row.events],
  empty: {
    artwork: IllustrationRouting,
    title: "No webhooks yet",
    guidance: "A webhook tells an app when something happens in another service, or the other way round."
  }
}

/**
 * The webhook record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const webhookRecord: RecordView<WebhookRow> = {
  name: (row) => row.label,
  Mark: ({ row }) => row.provider ? <AccountMark provider={row.provider} large /> : null,
  properties: false,
  History: false
}
