/**
 * Console command coverage.
 * @stability unstable
 * @since 0.0.1
 */
import { inventoryCommands } from "../features/access/atoms/inventoryActions.ts"
import { connectionsCommands } from "../features/connections/atoms/connectionsActions.ts"
import { deliveriesCommands } from "../features/connections/atoms/deliveriesActions.ts"
import { grantCommands } from "../features/connections/atoms/grants.ts"
import { retentionCommands } from "../features/data/atoms/retention.ts"
import { searchCommands } from "../features/data/atoms/searchActions.ts"
import { executionCommands } from "../features/execution/atoms/executionActions.ts"
import { intelligenceCommands } from "../features/intelligence/atoms/intelligenceActions.ts"
import { telemetryCommands } from "../features/observability/atoms/telemetryActions.ts"
import {
  changeInstallation,
  inviteGuest,
  manageHost,
  simulateAccess
} from "../features/platform/atoms/installations.ts"
import { setCapability, setQuota, setSchedule } from "../features/platform/atoms/workloads.ts"
import { installationChange } from "../features/settings/atoms/installation.ts"
import { notificationsCommands } from "../features/settings/atoms/notificationsActions.ts"
import type { Change } from "../lib/actions.ts"
import type { Operation } from "./operation.ts"

/**
 * Every action offered by the inspector has a live operation.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const commands: Record<Change["action"], Operation> = {
  inviteGuest,
  changeInstallation,
  manageHost,
  simulateAccess,
  installationChange,
  quota: setQuota,
  setSchedule,
  setCapability,
  ...executionCommands,
  ...deliveriesCommands,
  ...connectionsCommands,
  ...grantCommands,
  ...inventoryCommands,
  ...searchCommands,
  ...retentionCommands,
  ...telemetryCommands,
  ...intelligenceCommands,
  ...notificationsCommands
}
