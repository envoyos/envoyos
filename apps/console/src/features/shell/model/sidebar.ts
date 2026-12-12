import type { Page } from "./pages.ts"

/**
 * Start with daily destinations. All other pages remain searchable.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const defaults: ReadonlyArray<Page> = [
  "overview",
  "inbox",
  "activity",
  "applications",
  "deployments",
  "workflows",
  "runs",
  "queues",
  "storage",
  "agents",
  "usage",
  "accounts",
  "logs",
  "traces",
  "incidents"
]
