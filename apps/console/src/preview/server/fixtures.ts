/**
 * What every simulated read serves, by group, for the encode test.
 * @stability unstable
 * @since 0.0.1
 */
import { agentsFixtures } from "./agents.ts"
import { dashboardFixtures } from "./dashboard.ts"
import { eventsFixtures } from "./events.ts"
import { executionFixtures } from "./execution.ts"
import { installationsFixtures } from "./installations.ts"
import { integrationsFixtures } from "./integrations.ts"
import { intelligenceFixtures } from "./intelligence.ts"
import { machinesFixtures } from "./machines.ts"
import { mcpFixtures } from "./mcp.ts"
import { notificationsFixtures } from "./notifications.ts"
import { recoveryFixtures } from "./recovery.ts"
import { schedulesFixtures } from "./schedules.ts"
import { setupFixtures } from "./setup.ts"
import { systemFixtures } from "./system.ts"
import { telemetryFixtures } from "./telemetry.ts"
import { webhooksFixtures } from "./webhooks.ts"
import { workspaceMaintenanceFixtures } from "./workspaceMaintenance.ts"

/**
 * Every group's fixtures.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const fixtures = {
  ...systemFixtures,
  ...dashboardFixtures,
  ...executionFixtures,
  ...eventsFixtures,
  ...schedulesFixtures,
  ...machinesFixtures,
  ...notificationsFixtures,
  ...agentsFixtures,
  ...installationsFixtures,
  ...integrationsFixtures,
  ...intelligenceFixtures,
  ...mcpFixtures,
  ...workspaceMaintenanceFixtures,
  ...recoveryFixtures,
  ...webhooksFixtures,
  ...telemetryFixtures,
  ...setupFixtures
}
