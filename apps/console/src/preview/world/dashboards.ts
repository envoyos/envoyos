/**
 * The dashboards the preview apps declare.
 * @stability unstable
 * @since 0.0.1
 */
import type { Dashboard } from "../../features/observability/model/dashboard.ts"

/**
 * The dashboard of each preview app, by slug, as its release manifest would declare it.
 * @internal
 */
export const dashboards: Readonly<Record<string, Dashboard>> = {
  tide: [
    { name: "Account syncs", display: "counter", metric: "traces", operation: "Sync account" },
    { name: "Sync failures", display: "counter", metric: "failures", operation: "Sync account" },
    { name: "Archive runs", display: "counter", metric: "traces", operation: "Archive activity" },
    { name: "Account sync time", display: "chart", metric: "p95", operation: "Sync account" },
    { name: "Archive activity", display: "chart", metric: "traces", operation: "Archive activity" }
  ],
  drive: [
    { name: "Indexing jobs", display: "counter", metric: "traces", operation: "Index documents" },
    { name: "Checksum failures", display: "counter", metric: "failures", operation: "Verify checksums" },
    { name: "Indexing time", display: "chart", metric: "p50", operation: "Index documents" },
    { name: "Checksum checks", display: "chart", metric: "traces", operation: "Verify checksums" }
  ],
  photos: [{ name: "Thumbnail jobs", display: "chart", metric: "traces", operation: "Generate thumbnails" }],
  analytics: [{ name: "Project refresh time", display: "chart", metric: "p95", operation: "Refresh project metrics" }],
  journal: [{ name: "Entries saved", display: "counter", metric: "traces", operation: "Save entry" }]
}
