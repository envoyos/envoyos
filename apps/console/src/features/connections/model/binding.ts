/**
 * App access to connected accounts as the Console reads it.
 * @stability unstable
 * @since 0.0.1
 */
import { BindingPolicy, Environment } from "@envoyos/protocol/Integrations"
import { Schema } from "effect"

import { providerLabel } from "../../../lib/providers.ts"
import { accessLabel } from "./access.ts"
import type { Account } from "./account.ts"
import type { ToolOperation } from "./toolOperation.ts"

/**
 * One app slot bound to an account target, with the operations it may call.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Binding = Schema.Struct({
  id: Schema.String,
  app: Schema.String,
  slot: Schema.String,
  provider: Schema.String,
  connection: Schema.String,
  environment: Environment,
  kind: Schema.String,
  target: Schema.String,
  targetLabel: Schema.optionalKey(Schema.NullOr(Schema.String)),
  revision: Schema.Int,
  active: Schema.Boolean,
  operations: Schema.Array(Schema.String),
  policy: Schema.optionalKey(BindingPolicy),
  allowedOperations: Schema.optionalKey(Schema.Array(Schema.String))
})

/**
 * The decoded type of `Binding`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Binding = typeof Binding.Type

/**
 * One page of the targets an account can reach. `next` is `null` on the last page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const TargetPage = Schema.Struct({
  targets: Schema.Array(Schema.Struct({
    id: Schema.String,
    label: Schema.String,
    allowedOperations: Schema.optionalKey(Schema.Array(Schema.String))
  })),
  next: Schema.NullOr(Schema.String)
})

/**
 * The decoded type of `TargetPage`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TargetPage = typeof TargetPage.Type

/**
 * Whether a grant works now, in the words every list and page uses. A grant pauses while its account cannot sign in.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function bindingStatus(binding: Binding, account: Pick<Account, "state"> | undefined, now: number): string {
  if (binding.policy?.expiresAt !== undefined && binding.policy.expiresAt <= now) return "Expired"
  if (account?.state === "reauthorize") return "Paused"

  return binding.active ? "On" : "Off"
}

/**
 * One grant with the columns its list shows: the app as its name, the account it uses, and what it may do there.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function bindingRow(binding: Binding, context: {
  readonly app: string
  readonly account: Account | undefined
  readonly operations: ReadonlyArray<ToolOperation>
  readonly now: number
}) {
  const { app, account, operations, now } = context

  return {
    ...binding,
    name: app,
    connectedTo: account?.label ?? providerLabel("account", binding.provider),
    reaches: binding.kind === "account" ? "Whole account" : binding.targetLabel ?? binding.target,
    access: accessLabel(binding.operations, operations),
    // The status says when a grant ran out, so this column names only a future end.
    expires: binding.active ? binding.policy?.expiresAt : undefined,
    status: bindingStatus(binding, account, now)
  }
}
