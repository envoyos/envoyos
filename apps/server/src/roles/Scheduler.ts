/**
 * The scheduler role: every durable background job as one scheduler task, run by one cluster singleton.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { purge } from "@envoyos/agents/library/Memory"
import { stages as agentStages } from "@envoyos/agents/Runner"
import * as Scheduler from "@envoyos/database/Scheduler"
import { observeApplications } from "@envoyos/events/Applications"
import { deliver } from "@envoyos/events/Dispatch"
import { sweep } from "@envoyos/integrations/Executions"
import { probe } from "@envoyos/integrations/Health"
import * as Sync from "@envoyos/integrations/Sync"
import * as Outgoing from "@envoyos/integrations/webhooks/Outgoing"
import * as Notifications from "@envoyos/notifications/Dispatcher"
import { collect as collectRecovery } from "@envoyos/recovery/Health"
import { embedPass } from "@envoyos/search/Embedding"
import { pendingBatch } from "@envoyos/search/External"
import { retire } from "@envoyos/search/Models"
import { moveBatch } from "@envoyos/storage/maintenance/Placement"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { collect } from "@envoyos/telemetry/operations/Gauges"
import type { PollOperation } from "@envoyos/telemetry/Telemetry"
import { installRepair } from "@envoyos/workflows/Schedules"
import { tick as toolFlows } from "@envoyos/workflows/ToolRunner"
import { Config, Duration, Effect, Layer, Schema } from "effect"
import { Singleton } from "effect/cluster"

import type { executionSettings } from "../config/ExecutionSettings.ts"
import type { ServerConfig } from "../config/ServerConfig.ts"
import { tick as automations } from "../modules/events/Automations.ts"
import { consumers } from "../modules/events/Dispatch.ts"
import { LiveUpdates } from "../modules/live/LiveUpdates.ts"
import { alertRecovery } from "../modules/recovery/Alerts.ts"
import { run as retention } from "../modules/retention/Retention.ts"
import { stages as workflowStages } from "../modules/workflows/Dispatcher.ts"

// A subscriber without a scheduler task is a wiring bug, so the role refuses to start.
class UnnamedTask extends Schema.TaggedError<UnnamedTask>()("UnnamedTask", {
  subscribers: Schema.Array(Schema.String)
}) {}

/**
 * The scheduler task of each event subscriber. Records.test.ts keeps it equal to the `events.subscribers` rows.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const subscriberTasks: Record<string, PollOperation> = {
  search: "Events.search",
  "search.rebuild": "Events.searchRebuild",
  live: "Events.live",
  webhooks: "Events.webhooks",
  inbox: "Events.inbox"
}

const idle = Scheduler.Outcome.Idle({ next: undefined })

// Each published batch marks its documents delivered, so another pass ends once nothing is left.
const published = ({ submitted }: { readonly submitted: number }) => submitted > 0 ? Scheduler.Outcome.Worked() : idle

/**
 * Builds the task list and registers the coordinator as the `workspace.scheduler` singleton in the `scheduler` shard
 * group, so two scheduler processes never run the same task. A failover restarts it on another runner with every task
 * due.
 *
 * | Task | Wake keys | `next` | Cadence |
 * | --- | --- | --- | --- |
 * | `Workflows.*` (six stages) | `workflows` | leases, deadlines, approvals, schedules and due runs | |
 * | `Agents.*` (four stages) | `agents` | deadlines, retention, definition times and due steps | |
 * | `Events.<subscriber>` | `events:<subscriber>` | the subscriber's earliest due delivery | |
 * | `Automations.tick` | `automations` | earliest due execution of an active rule | |
 * | `ToolFlows.tick` | `toolflows` | earliest flow time, or 5 s while a ready step waits | |
 * | `Integrations.sync`, `Webhooks.poll`, `Notifications.poll` | `sync`, `webhooks`, `notifications` | earliest due row | |
 * | `Storage.move`, `Search.publish` | `storage.move`, `search.publish` | none | |
 * | `Search.embed` | `search.embed` | earliest due embedding queue row | |
 * | `Search.retire` | | 24 hours after the activation that retired a model | |
 * | `Retention.run` | | | 1 hour |
 * | `Memory.expire`, `Integrations.recover`, `Integrations.health` | | | 10 minutes |
 * | `Telemetry.collect`, `Recovery.health`, `Recovery.reports` | | | 60 seconds, when configured |
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const scheduler = (config: ServerConfig, settings: Config.Success<typeof executionSettings>) =>
  Layer.unwrap(Effect.gen(function*() {
    const apps = config.apps.map((app) => app.id)
    const live = yield* LiveUpdates
    const delivery = yield* pendingBatch

    yield* installRepair()
    yield* observeApplications(apps)

    // The coordinator logs a failed pass. Reporting needs telemetry, which the database package cannot depend on.
    const task = <E, R>(
      name: PollOperation,
      run: Effect.Effect<Scheduler.Outcome, E, R>,
      wake: ReadonlyArray<string>
    ): Scheduler.Task<R, PollOperation> => ({ name, run: Effect.tapCause(run, reportCause), wake })

    const cadence = <A, E, R>(
      name: PollOperation,
      run: Effect.Effect<A, E, R>,
      every: Duration.Input
    ): Scheduler.Task<R, PollOperation> => ({
      name,
      run: run.pipe(Effect.as(idle), Effect.tapCause(reportCause)),
      every
    })

    const workflows = workflowStages(config)
    const agents = agentStages(apps, true, settings.agentDispatchBatchSize)

    const registered = consumers(apps, live)
    const unnamed = [...registered.keys()].filter((subscriber) => !(subscriber in subscriberTasks))
    if (unnamed.length) return yield* Effect.die(new UnnamedTask({ subscribers: unnamed }))

    const events = Array.from(
      registered,
      ([subscriber, consume]) =>
        task(subscriberTasks[subscriber], deliver(subscriber, consume), ["events:" + subscriber])
    )

    const monitored = yield* Config.String("TELEMETRY_ENDPOINT").pipe(Config.withDefault(""))
    const backups = yield* Config.Boolean("BACKUP_ENABLED").pipe(Config.withDefault(false))
    const reports = yield* Config.String("BACKUP_REPORTS").pipe(Config.withDefault(""))
    const storage = yield* Config.String("STORAGE_DIRECTORY").pipe(Config.withDefault(""))

    const tasks = [
      task("Workflows.expire", workflows.expire, ["workflows"]),
      task("Workflows.recoverInstalled", workflows.recoverInstalled, ["workflows"]),
      task("Workflows.recover", workflows.recover, ["workflows"]),
      task("Workflows.sweep", workflows.sweep, ["workflows"]),
      task("Workflows.schedules", workflows.schedules, ["workflows"]),
      task("Workflows.deliver", workflows.deliver, ["workflows"]),
      task("Agents.expire", agents.expire, ["agents"]),
      task("Agents.dispatch", agents.dispatch, ["agents"]),
      task("Agents.join", agents.join, ["agents"]),
      task("Agents.claim", agents.claim, ["agents"]),
      ...events,
      task("Automations.tick", automations, ["automations"]),
      task("ToolFlows.tick", toolFlows(apps), ["toolflows"]),
      ...storage ? [task("Storage.move", moveBatch, ["storage.move"])] : [],
      ...delivery ? [task("Search.publish", Effect.map(delivery, published), ["search.publish"])] : [],
      task("Search.embed", embedPass, ["search.embed"]),
      task("Search.retire", retire, []),
      task("Integrations.sync", Sync.tick(apps, settings.integrationConcurrency), ["sync"]),
      task("Webhooks.poll", Outgoing.tick(apps, settings.webhookConcurrency), ["webhooks"]),
      task("Notifications.poll", Notifications.dispatch(settings.notificationConcurrency), ["notifications"]),
      cadence("Retention.run", retention, "1 hour"),
      cadence("Memory.expire", purge, "10 minutes"),
      cadence("Integrations.recover", sweep, "10 minutes"),
      cadence("Integrations.health", probe(apps, settings.integrationConcurrency), "10 minutes"),
      ...monitored ? [cadence("Telemetry.collect", collect(apps), "60 seconds")] : [],
      ...monitored && backups ? [cadence("Recovery.health", collectRecovery, "60 seconds")] : [],
      ...reports ? [cadence("Recovery.reports", alertRecovery, "60 seconds")] : []
    ]

    return Singleton.make(
      "workspace.scheduler",
      Scheduler.run<Effect.Services<typeof tasks[number]["run"]>, PollOperation>(tasks, {
        ceiling: Duration.millis(settings.schedulerIdleMaxMs),
        fallback: Duration.millis(settings.schedulerFallbackMs),
        concurrency: settings.schedulerConcurrency
      }),
      { shardGroup: "scheduler" }
    )
  }))
