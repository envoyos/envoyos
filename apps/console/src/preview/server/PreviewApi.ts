/**
 * Console's simulated server: `HttpApiBuilder.layer(ConsoleApi)` with one handler layer per API group, over the
 * preview store, behind the same session middleware contracts production declares.
 * @stability unstable
 * @since 0.0.1
 */
import { Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { ConsoleApi } from "../api.ts"
import { agentsGroup } from "./agents.ts"
import { confirmGroup } from "./confirm.ts"
import { dashboardGroup, overviewGroup } from "./dashboard.ts"
import { eventsGroup } from "./events.ts"
import { executionGroup } from "./execution.ts"
import { installationsGroup } from "./installations.ts"
import { integrationsGroup } from "./integrations.ts"
import { intelligenceGroup } from "./intelligence.ts"
import { machinesGroup } from "./machines.ts"
import { mcpGroup } from "./mcp.ts"
import { notificationsGroup } from "./notifications.ts"
import { recoveryGroup } from "./recovery.ts"
import { schedulesGroup } from "./schedules.ts"
import { sessionLayer } from "./session.ts"
import { setupGroup } from "./setup.ts"
import { systemGroup } from "./system.ts"
import { telemetryGroup } from "./telemetry.ts"
import { webhooksGroup } from "./webhooks.ts"
import { workspaceMaintenanceGroup } from "./workspaceMaintenance.ts"

/**
 * The server `Transport.layer` serves in the page.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const server = HttpApiBuilder.layer(ConsoleApi).pipe(
  Layer.provide([
    systemGroup,
    confirmGroup,
    dashboardGroup,
    overviewGroup,
    executionGroup,
    eventsGroup,
    schedulesGroup,
    machinesGroup,
    notificationsGroup,
    agentsGroup,
    installationsGroup,
    integrationsGroup,
    intelligenceGroup,
    mcpGroup,
    workspaceMaintenanceGroup,
    recoveryGroup,
    webhooksGroup,
    telemetryGroup,
    setupGroup
  ]),
  Layer.provide(sessionLayer)
)
