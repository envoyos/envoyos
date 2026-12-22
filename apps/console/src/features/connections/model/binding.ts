/**
 * App access to connected accounts as the Console reads it.
 * @stability unstable
 * @since 0.0.1
 */
import { BindingPolicy, Environment } from "@envoyos/protocol/Integrations"
import { Schema } from "effect"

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
 * One binding with the columns the grant list shows: the slot as its name, the account it reaches, its operations,
 * expiry and status.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function bindingRow(binding: Binding, account = "") {
  return {
    ...binding,
    connectedTo: account,
    name: binding.slot,
    access: binding.operations.join(", "),
    expires: binding.policy?.expiresAt,
    status: binding.active ? "Active" : "Revoked"
  }
}
