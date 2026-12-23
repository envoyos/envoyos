/**
 * The background operations of a server process: scheduler tasks and the spans they run, which the waterfall keeps
 * apart from request work.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Scheduler task names, in the order the scheduler registers them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const polls = [
  "Workflows.expire",
  "Workflows.recoverInstalled",
  "Workflows.recover",
  "Workflows.sweep",
  "Workflows.schedules",
  "Workflows.deliver",
  "Agents.expire",
  "Agents.dispatch",
  "Agents.join",
  "Agents.claim",
  "Events.search",
  "Events.searchRebuild",
  "Events.live",
  "Events.webhooks",
  "Events.inbox",
  "Events.apps",
  "Automations.tick",
  "ToolFlows.tick",
  "Storage.move",
  "Search.publish",
  "Search.embed",
  "Search.retire",
  "Integrations.sync",
  "Webhooks.poll",
  "Notifications.poll",
  "Retention.run",
  "Memory.expire",
  "AI.prices",
  "Integrations.recover",
  "Integrations.health",
  "Telemetry.collect",
  "Recovery.health",
  "Recovery.reports"
] as const

/**
 * Every background span name: the scheduler tasks and the passes they run inside.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const background: ReadonlySet<string> = new Set([
  ...polls,
  "Schedules.tick",
  "Workers.recover",
  "Events.reserve",
  "Notifications.tick",
  "Events.observeApplications"
])
