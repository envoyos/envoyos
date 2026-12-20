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
    ["activity", "Activity", Icons.ActivityIcon]
  ]],
  ["Applications", [
    ["applications", "Applications", Icons.LayoutGridIcon],
    ["deployments", "Deployments", Icons.RocketIcon],
    ["machines", "Machines", Icons.MonitorIcon],
    ["infrastructure", "Resources", Icons.GaugeIcon]
  ]],
  ["Automations", [
    ["automations", "Automations", Icons.ZapIcon],
    ["workflows", "Workflows", Icons.Workflow],
    ["runs", "Runs", Icons.PlayIcon],
    ["schedules", "Schedules", Icons.CalendarIcon],
    ["queues", "Queues", Icons.LayersIcon],
    ["events", "Events", Icons.ZapIcon]
  ]],
  ["Inbox", [
    ["inbox", "Inbox", Icons.InboxIcon],
    ["approvals", "Approvals", Icons.CircleCheckIcon]
  ]],
  ["Data", [
    ["database", "PostgreSQL", Icons.DatabaseIcon],
    ["storage", "Storage", Icons.HardDriveIcon],
    ["uploads", "Uploads", Icons.UploadIcon],
    ["cache", "Cache", Icons.LayersIcon],
    ["search", "Search index", Icons.Search],
    ["backups", "Backups", Icons.ArchiveIcon],
    ["retention", "Retention", Icons.HistoryIcon]
  ]],
  ["Intelligence", [
    ["usage", "Usage", Icons.ChartLineIcon],
    ["models", "Profiles", Icons.Boxes],
    ["providers", "Providers", Icons.PlugIcon],
    ["ai-access", "Model access", Icons.LinkIcon],
    ["agents", "Agents", Icons.OrbitIcon],
    ["agent-runs", "Agent runs", Icons.HistoryIcon],
    ["budgets", "Budgets", Icons.WalletIcon],
    ["mcp", "MCP", Icons.PlugIcon]
  ]],
  ["Connections", [
    ["accounts", "Accounts", Icons.UserRound],
    ["bindings", "App access", Icons.LinkIcon],
    ["integrations", "Tools", Icons.PuzzleIcon],
    ["executions", "Requests", Icons.SendIcon],
    ["webhooks", "Webhooks", Icons.GlobeIcon]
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
    ["guests", "Members", Icons.UsersIcon],
    ["shares", "Sharing", Icons.Share2Icon],
    ["sessions", "Sessions", Icons.Fingerprint],
    ["devices", "Devices", Icons.Laptop],
    ["credentials", "Credentials", Icons.KeyRound]
  ]],
  ["Workspace", [
    ["settings", "General", Icons.SettingsIcon],
    ["notifications", "Notifications", Icons.BellIcon]
  ]],
  ["System", [
    ["audit", "Audit log", Icons.ShieldCheck],
    ["services", "Services", Icons.HardDriveIcon],
    ["updates", "Updates", Icons.DownloadIcon]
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
