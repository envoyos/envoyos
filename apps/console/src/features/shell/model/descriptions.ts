import type { Page } from "./pages.ts"

/**
 * Route metadata stays independent of private record names and search terms.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const descriptions = {
  automations: "Connect application events to approved jobs, processing and notifications.",
  overview:
    "Check workspace health, review recent activity and follow requests across the apps and services running on your server.",
  inbox:
    "Read notifications from your applications, review unresolved alerts and mark messages as read in your private workspace inbox.",
  activity:
    "Follow workspace changes by date and application. Open individual events to inspect their source, resource and related request trace.",
  applications:
    "Browse installed applications, check registered capabilities and open the logs, traces and workflows associated with each app.",
  deployments:
    "Inspect the running workspace release, confirm its revision and readiness and review which capabilities the server reports.",
  machines:
    "Review worker heartbeats, compare reported and approved capacity and investigate the recent jobs assigned to each machine.",
  infrastructure:
    "Check server resources and inspect the latest infrastructure samples to identify capacity limits in your workspace.",
  workflows:
    "Browse registered workflows, inspect concurrency limits and retry policies and review recent runs for each application.",
  runs: "Review workflow attempts and execution times, investigate failures and retry eligible work from the console.",
  schedules:
    "Check upcoming jobs in local time, inspect recurrence rules and review paused schedules across your applications.",
  queues:
    "Inspect pending jobs, monitor queue depth and locate work waiting for capacity or another execution attempt.",
  events:
    "Compare event frequency, inspect resource revisions and follow correlated traces from your application event stream.",
  approvals:
    "Review pending operations and inspect the request behind each approval before allowing or rejecting the action.",
  database: "Check PostgreSQL health and inspect database activity and maintenance information for your workspace.",
  storage:
    "Browse stored objects, review file sizes and inspect storage ownership and metadata across your applications.",
  uploads: "Track file transfers, inspect incomplete uploads and identify items that need attention in your workspace.",
  cache: "Review cache activity and maintenance statistics for the services running on your server.",
  search: "Check indexing progress and inspect the search index used to find records across your workspace.",
  backups:
    "Find the latest verified recovery point, compare backup sizes and inspect verification status before a restore.",
  providers: "Manage encrypted API keys and check which models each connection offers.",
  models: "Set capabilities and prices for reusable model profiles.",
  "ai-access": "Choose which model each application can use for a task.",
  agents:
    "Inspect registered agents and their available capabilities before reviewing recent tasks and execution outcomes.",
  "agent-runs":
    "Follow individual agent runs, check their status and inspect execution details when an operation fails.",
  mcp: "Review Model Context Protocol access and inspect the tools available to connected clients in your workspace.",
  usage:
    "Review AI usage and model costs across applications and compare recorded consumption with your spending limits.",
  budgets: "Set spending limits for AI workloads and check how much of each application's budget remains available.",
  accounts: "Manage connected provider accounts, check connection status and inspect which applications have access.",
  bindings: "Review which applications can use each connected account and manage the permissions granted to them.",
  integrations:
    "Explore available provider operations and review the actions that connected apps can request through workspace.",
  executions: "Inspect requests to connected services, review outcomes and follow the history of provider operations.",
  webhooks:
    "Inspect webhook subscriptions and delivery status to troubleshoot events exchanged with external services.",
  notifications: "Manage delivery preferences, review notification rules and choose quiet hours for workspace alerts.",
  logs:
    "Filter server logs by application, severity and time range. Inspect individual entries and open related request traces.",
  traces:
    "Find slow or failed requests and compare span timings, database activity and work that continued after the HTTP response.",
  metrics:
    "Explore service metrics over time and inspect recent samples to investigate performance or availability changes.",
  errors:
    "Investigate recorded errors, review when they occurred and follow related requests to identify affected operations.",
  incidents:
    "Track active and resolved incidents, inspect affected services and follow the timeline of each interruption.",
  alerts:
    "Review monitoring alerts and inspect the conditions that need attention across your applications and services.",
  guests: "Manage guest invitations and review the access available to people who have been invited to your workspace.",
  shares: "Review shared items, check link expiry and manage access to resources shared outside your workspace.",
  sessions: "Inspect active sign-ins, check session expiry and revoke access from browsers you no longer use.",
  devices:
    "Review paired devices and manage the connections that allow extensions and clients to access your applications.",
  credentials:
    "Review credential metadata and manage access to encrypted secrets without displaying their stored values.",
  audit: "Review administrative actions, check when access changed and inspect security events recorded by workspace.",
  updates: "Check for releases, review migrations and manage the apps available on this installation.",
  services: "Check configured providers and service availability.",
  settings:
    "Choose which sections appear in the sidebar and adjust the appearance and navigation of your private console."
} satisfies Record<Page, string>
