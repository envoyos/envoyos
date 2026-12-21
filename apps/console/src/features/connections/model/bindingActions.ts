/**
 * What the owner can do with one app binding.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Binding } from "./binding.ts"

/**
 * Binding actions.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const bindingActions = {
  revoke: {
    label: "Remove access",
    receipt: "Access removed",
    danger: true,
    available: (binding) => binding.active
  }
} satisfies Record<string, RecordAction<Binding>>
