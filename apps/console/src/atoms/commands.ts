/**
 * Console command coverage.
 * @stability unstable
 * @since 0.0.1
 */
import type { Change } from "../features/records/model/actions.ts"
import { connectionsCommands } from "./mutations/connections.ts"
import { deliveriesCommands } from "./mutations/deliveries.ts"
import { executionCommands } from "./mutations/execution.ts"
import type { Operation } from "./mutations/input.ts"
import { intelligenceCommands } from "./mutations/intelligence.ts"
import { inventoryCommands } from "./mutations/inventory.ts"
import { notificationsCommands } from "./mutations/notifications.ts"
import { telemetryCommands } from "./mutations/telemetry.ts"

/**
 * Every action offered by the inspector has a live operation.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const commands: Record<Change["action"], Operation> = {
  ...executionCommands,
  ...deliveriesCommands,
  ...connectionsCommands,
  ...inventoryCommands,
  ...telemetryCommands,
  ...intelligenceCommands,
  ...notificationsCommands
}
