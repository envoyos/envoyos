/**
 * Local workflow administration using trusted database credentials. Each command group lives in `operator/`.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { AIConfig } from "@envoyos/ai/AIConfig"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import * as OutboundHttp from "@envoyos/integrations/OutboundHttp"
import { platformVersion } from "@envoyos/protocol/Version"
import { SearchConfig } from "@envoyos/search/SearchConfig"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { Effect, Layer } from "effect"
import { Command } from "effect/cli"

import { ProcessingSettings } from "./config/ProcessingSettings.ts"
import { providerConfig } from "./config/ProviderOverlay.ts"
import { TelemetrySettings } from "./config/TelemetrySettings.ts"
import { processing } from "./modules/processing/Command.ts"
import { applications } from "./operator/Applications.ts"
import { events } from "./operator/Events.ts"
import { bindings, connections, integrations, syncs, webhooks } from "./operator/Integrations.ts"
import { agents, ai, mcp, memory, skills } from "./operator/Intelligence.ts"
import { notifications } from "./operator/Notifications.ts"
import { asOwner, withPrincipal } from "./operator/Owner.ts"
import { retention } from "./operator/Retention.ts"
import { approvals, jobs, machines, runs, schedules } from "./operator/Workflows.ts"
import { telemetryCommands } from "./TelemetryOperator.ts"

Command.make("operator").pipe(
  Command.withSubcommands([
    applications,
    ...telemetryCommands(asOwner),
    processing(withPrincipal),
    jobs,
    runs,
    retention,
    schedules,
    machines,
    events,
    approvals,
    integrations,
    connections,
    bindings,
    webhooks,
    notifications,
    syncs,
    ai,
    agents,
    skills,
    memory,
    mcp
  ]),
  Command.run({ version: platformVersion }),
  Effect.provide([AIConfig.layer, IntegrationsConfig.layer, SearchConfig.layer, TelemetryConfig.layer]),
  Effect.provide([
    NodeServices.layer,
    OutboundHttp.layer,
    Layer.merge(TelemetrySettings.layer, ProcessingSettings.layer).pipe(
      Layer.provideMerge(providerConfig.pipe(Layer.provide(OutboundHttp.layer)))
    )
  ]),
  NodeRuntime.runMain
)
