/**
 * The execution pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { CalendarIcon, CircleCheckIcon, LayersIcon, PlayIcon, Workflow, ZapIcon } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The execution pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const executionPages = {
  automations: {
    label: "Automations",
    icon: ZapIcon,
    section: "Automations",
    description: "Connect application events to approved jobs, processing and notifications.",
    records: false
  },
  workflows: {
    label: "Workflows",
    icon: Workflow,
    section: "Automations",
    description:
      "Browse registered workflows, inspect concurrency limits and retry policies and review recent runs for each application.",
    recordPath: true
  },
  runs: {
    label: "Runs",
    icon: PlayIcon,
    section: "Automations",
    description:
      "Review workflow attempts and execution times, investigate failures and retry eligible work from the console.",
    recordPath: true
  },
  schedules: {
    label: "Schedules",
    icon: CalendarIcon,
    section: "Automations",
    description:
      "Check upcoming jobs in local time, inspect recurrence rules and review paused schedules across your applications.",
    recordPath: true
  },
  queues: {
    label: "Queues",
    icon: LayersIcon,
    section: "Automations",
    description:
      "Inspect pending jobs, monitor queue depth and locate work waiting for capacity or another execution attempt."
  },
  events: {
    label: "Events",
    icon: ZapIcon,
    section: "Automations",
    description:
      "Compare event frequency, inspect resource revisions and follow correlated traces from your application event stream."
  },
  approvals: {
    label: "Approvals",
    icon: CircleCheckIcon,
    section: "Inbox",
    description:
      "Review pending operations and inspect the request behind each approval before allowing or rejecting the action."
  }
} as const satisfies Record<string, PageDefinition>
