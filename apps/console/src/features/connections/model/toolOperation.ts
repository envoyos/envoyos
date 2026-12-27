/**
 * The operation catalogue and tool call receipts as the Console reads them.
 * @stability unstable
 * @since 0.0.1
 */
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { humanize } from "../../../lib/humanize.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { targetName } from "./access.ts"

/**
 * One operation a provider offers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const ToolOperation = Schema.Struct({
  name: Schema.String,
  description: Schema.String,
  provider: Schema.String,
  target: Schema.String,
  risk: Schema.String,
  scopes: Schema.optionalKey(Schema.Array(Schema.String)),
  approval: Schema.Boolean
})

/**
 * The decoded type of `ToolOperation`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ToolOperation = typeof ToolOperation.Type

/**
 * The receipt of one tool call. `source` is `owner` for calls made from the Console.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Execution = Schema.Struct({
  id: Schema.String,
  app: Schema.String,
  binding: BindingId,
  connection: Schema.String,
  operation: Schema.String,
  state: Schema.String,
  started: Schema.Number,
  target: Schema.optionalKey(Schema.String),
  source: Schema.optionalKey(Schema.String),
  digest: Schema.optionalKey(Schema.String)
})

/**
 * The decoded type of `Execution`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Execution = typeof Execution.Type

/**
 * A description as a name: without its full stop, or the method and path an imported API puts before its summary.
 *
 * ```ts
 * import { toolTitle } from "./features/connections/model/toolOperation.ts"
 *
 * toolTitle("GET /v1/books — Search books") // "Search books"
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const toolTitle = (description: string) => description.replace(/^[A-Z]+ \S+ — /, "").replace(/\.$/, "")

/**
 * One operation with the columns the tool list shows, in the owner's words.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operationRow = (operation: ToolOperation) => ({
  ...operation,
  id: operation.name,
  service: operation.provider === "openapi"
    ? humanize(operation.name.split(".")[1] ?? "API")
    : providerLabel("account", operation.provider),
  effect: operation.risk === "read" ? "Reads" : operation.risk === "delete" ? "Deletes" : "Changes",
  access: operation.approval ? "Asks you first" : "Runs by itself",
  where: targetName(operation.target)
})

const states: Readonly<Record<string, string>> = {
  pending: "Waiting for you",
  approved: "Approved",
  // A saved request between two steps.
  ready: "Running",
  unknown: "Needs your check"
}

/**
 * The words a request's or a saved run's `state` shows.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const requestStatus = (state: string) => states[state] ?? humanize(state)

/**
 * One request with the columns its list shows: what was asked in words, by whom and through which account.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const executionRow = (execution: Execution, account: string) => ({
  ...execution,
  name: humanize(execution.operation.replace(/^openapi\.[^.]+\./, "")),
  status: requestStatus(execution.state),
  source: execution.source === "owner" ? "You" : "The app",
  connectedTo: account
})
