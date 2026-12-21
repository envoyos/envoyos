/**
 * Console command coverage.
 * @stability unstable
 * @since 0.0.1
 */
import { notificationsCommands } from "../features/activity/atoms/inboxCommands.ts"
import { connectionsCommands } from "../features/connections/atoms/connectionsActions.ts"
import { deliveriesCommands } from "../features/connections/atoms/deliveriesActions.ts"
import { grantCommands } from "../features/connections/atoms/grants.ts"
import { executionCommands } from "../features/execution/atoms/executionActions.ts"
import { intelligenceCommands } from "../features/intelligence/atoms/intelligenceActions.ts"
import { platformCommands } from "../features/platform/atoms/retired.ts"
import type { Change } from "../lib/recordActions.ts"
import type { Operation } from "./operation.ts"

/**
 * The live operation of each action still on the shared dialog. Features that own their writes have no entry, and
 * their action names stay in `labels` only for the preview fixtures.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const commands: Partial<Record<Change["action"], Operation>> = {
  ...platformCommands,
  ...executionCommands,
  ...deliveriesCommands,
  ...connectionsCommands,
  ...grantCommands,
  ...intelligenceCommands,
  ...notificationsCommands
}
