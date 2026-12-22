/**
 * How the connection lists show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationPermissions } from "@envoyos/ui/illustrations/identity"
import { IllustrationRouting } from "@envoyos/ui/illustrations/infrastructure"
import { IllustrationActivity, IllustrationConnections } from "@envoyos/ui/illustrations/workspace"

import { standardColumns } from "../../../components/columns.tsx"
import { title } from "../../../lib/displayRecord.ts"
import { humanize, operationNames } from "../../../lib/humanize.ts"
import { type Listing, opens } from "../../../lib/listing.ts"
import { executionName } from "../../execution/model/recordName.ts"
import type { Account } from "./account.ts"
import type { bindingRow } from "./binding.ts"
import type { Execution, ToolOperation } from "./toolOperation.ts"
import type { Webhook } from "./webhook.ts"

/**
 * A binding as its list shows it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BindingRow = ReturnType<typeof bindingRow>

/**
 * A tool operation with the access it needs.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OperationRow = ToolOperation & { readonly access: string }

/**
 * The account list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const accountList: Listing<Account> = {
  columns: standardColumns<Account>([
    "status",
    "accountProvider",
    "environment"
  ]),
  link: opens("accounts"),
  empty: {
    artwork: IllustrationConnections,
    guidance: "Connect an account before granting an application access to it."
  }
}

/**
 * The binding list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const bindingList: Listing<BindingRow> = {
  columns: standardColumns<BindingRow>([
    "status",
    "app",
    "accountProvider",
    "kind",
    "environment",
    "expires",
    "access",
    "revision",
    "connectedTo"
  ]),
  link: opens("bindings"),
  empty: {
    artwork: IllustrationPermissions,
    title: "No apps have access",
    guidance: "A grant limits an application to specific operations on one account."
  }
}

/**
 * Known operations read as words, and others by their description.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operationList: Listing<OperationRow> = {
  columns: standardColumns<OperationRow>([
    "status",
    "accountProvider",
    "risk",
    "access",
    "target"
  ]),
  name: (row) => {
    const value = title(row)
    if (operationNames.has(value)) return humanize(value)
    return row.description || value
  },
  link: opens("integrations"),
  empty: { artwork: IllustrationConnections }
}

/**
 * The execution list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const executionList: Listing<Execution> = {
  columns: standardColumns<Execution>([
    "status",
    "app",
    "operation",
    "source",
    "started",
    "target"
  ]),
  name: executionName,
  link: opens("executions"),
  empty: {
    artwork: IllustrationActivity,
    guidance: "Calls to connected services appear here with their outcomes."
  }
}

/**
 * The webhook list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const webhookList: Listing<Webhook> = {
  columns: standardColumns<Webhook>([
    "status",
    "app",
    "accountProvider",
    "rejected",
    "version"
  ]),
  link: opens("webhooks"),
  empty: { artwork: IllustrationRouting, guidance: "Add a webhook to receive events from a connected service." }
}
