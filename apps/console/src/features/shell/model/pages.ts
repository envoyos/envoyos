/**
 * The same destinations drive navigation, keyboard search and deep links.
 * @stability unstable
 * @since 0.0.1
 */
import * as Icons from "@envoyos/ui/icons"

/**
 * Routes grouped by the work they support.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const groups = [
  ["Console", [
    ["overview", "Overview", Icons.HouseIcon],
    ["inbox", "Inbox", Icons.InboxIcon],
    ["activity", "Activity", Icons.ActivityIcon]
  ]],
  ["Platform", [
    ["applications", "Applications", Icons.LayoutGridIcon],
    ["deployments", "Deployments", Icons.RocketIcon],
    ["machines", "Machines", Icons.MonitorIcon],
    ["infrastructure", "Resources", Icons.GaugeIcon]
  ]],
  ["Execution", [
    ["workflows", "Workflows", Icons.Workflow],
    ["runs", "Runs", Icons.PlayIcon],
    ["schedules", "Schedules", Icons.CalendarIcon],
    ["queues", "Queues", Icons.LayersIcon],
    ["events", "Events", Icons.ZapIcon],
    ["approvals", "Approvals", Icons.CircleCheckIcon]
  ]],
  ["Data", [
    ["database", "PostgreSQL", Icons.DatabaseIcon],
    ["storage", "Storage", Icons.HardDriveIcon],
    ["uploads", "Uploads", Icons.UploadIcon],
    ["cache", "Cache", Icons.LayersIcon],
    ["search", "Search index", Icons.Search],
    ["backups", "Backups", Icons.ArchiveIcon]
  ]],
  ["Intelligence", [
    ["models", "Models", Icons.Boxes],
    ["agents", "Agents", Icons.OrbitIcon],
    ["agent-runs", "Agent runs", Icons.HistoryIcon],
    ["mcp", "MCP", Icons.PlugIcon],
    ["usage", "Usage", Icons.ChartLineIcon],
    ["budgets", "Budgets", Icons.WalletIcon]
  ]],
  ["Connections", [
    ["accounts", "Accounts", Icons.UserRound],
    ["bindings", "App access", Icons.LinkIcon],
    ["integrations", "Operations", Icons.PuzzleIcon],
    ["executions", "Requests", Icons.SendIcon],
    ["webhooks", "Webhooks", Icons.GlobeIcon],
    ["notifications", "Notifications", Icons.BellIcon]
  ]],
  ["Observability", [
    ["logs", "Logs", Icons.TerminalIcon],
    ["traces", "Traces", Icons.GitMergeIcon],
    ["metrics", "Metrics", Icons.ChartSplineIcon],
    ["errors", "Errors", Icons.CircleAlert],
    ["incidents", "Incidents", Icons.TriangleAlertIcon],
    ["alerts", "Alerts", Icons.BellIcon]
  ]],
  ["Access", [
    ["guests", "Guests", Icons.UsersIcon],
    ["shares", "Shares", Icons.Share2Icon],
    ["sessions", "Sessions", Icons.Fingerprint],
    ["devices", "Devices", Icons.Laptop],
    ["credentials", "Credentials", Icons.KeyRound],
    ["audit", "Audit log", Icons.ShieldCheck],
    ["settings", "Settings", Icons.SettingsIcon]
  ]]
] as const

/**
 * Registered console pages.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Page = typeof groups[number][1][number][0]

/**
 * Flat list for the command palette.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const pages = groups.flatMap(([, items]): ReadonlyArray<typeof groups[number][1][number]> => items)

/**
 * Settings retain independent groups when the operator returns from a deep link.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const settingsGroups = [
  ["Preferences", ["settings", "notifications"]],
  ["Connections", ["accounts", "bindings", "webhooks"]],
  ["Access", ["guests", "shares", "sessions", "devices", "credentials", "audit"]],
  ["Intelligence", ["mcp", "budgets"]]
] as const satisfies ReadonlyArray<readonly [string, ReadonlyArray<Page>]>

/**
 * Identify routes that use the settings rail.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const inSettings = (page: Page) => settingsGroups.some(([, items]) => items.some((item) => item === page))
