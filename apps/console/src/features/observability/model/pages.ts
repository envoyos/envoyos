/**
 * The observability pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { ChartSplineIcon, CircleAlert, GitMergeIcon, TerminalIcon } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The observability pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const observabilityPages = {
  logs: {
    label: "Logs",
    icon: TerminalIcon,
    section: "Observability",
    description:
      "Filter server logs by application, severity and time range. Inspect individual entries and open related request traces.",
    timeRange: true,
    signals: "records",
    apps: "telemetry",
    params: ["level", "trace"],
    keep: ["q", "level", "trace"]
  },
  traces: {
    recordReplacesList: true,
    label: "Traces",
    icon: GitMergeIcon,
    section: "Observability",
    description:
      "Find slow or failed requests and compare span timings, database activity and work that continued after the HTTP response.",
    recordPath: true,
    timeRange: true,
    signals: "traces",
    apps: "telemetry"
  },
  metrics: {
    label: "Metrics",
    icon: ChartSplineIcon,
    section: "Observability",
    description:
      "Explore service metrics over time and inspect recent samples to investigate performance or availability changes.",
    records: false,
    timeRange: true,
    signals: "records",
    apps: "telemetry"
  },
  errors: {
    label: "Errors",
    icon: CircleAlert,
    section: "Observability",
    description:
      "Investigate recorded errors, review when they occurred and follow related requests to identify affected operations.",
    records: false,
    timeRange: true,
    signals: "records",
    apps: "telemetry"
  }
} as const satisfies Record<string, PageDefinition>
