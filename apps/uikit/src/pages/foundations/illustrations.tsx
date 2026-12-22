/**
 * The Illustrations page of the UI kit catalog. Choose a drawing to see how it fits a workspace, setup flow or system
 * message.
 * @stability unstable
 * @since 0.0.1
 */
import { Empty } from "@envoyos/ui/empty"
import type { IllustrationProps } from "@envoyos/ui/illustration"
import { catalog, type IllustrationName } from "@envoyos/ui/illustrations/catalog"
import { Meter } from "@envoyos/ui/meter"
import { Progress } from "@envoyos/ui/progress"
import { SearchField } from "@envoyos/ui/search-field"
import { type ComponentType, useRef, useState } from "react"

import { CodeBlock, Preview, Section } from "../../docs/kit.tsx"
import Compact, { source as compactSource } from "../../examples/illustrations/Compact.tsx?example"
import EmptyState, { source as emptyStateSource } from "../../examples/illustrations/EmptyState.tsx?example"
import WithMeter, { source as withMeterSource } from "../../examples/illustrations/WithMeter.tsx?example"
import WithProgress, { source as withProgressSource } from "../../examples/illustrations/WithProgress.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Illustrations",
  group: "Basics",
  order: 6,
  lead: "Choose a drawing to see how it fits a workspace, setup flow or system message."
}

const drawings: Record<IllustrationName, ComponentType<IllustrationProps>> = {
  ...catalog.Workspace,
  ...catalog.Infrastructure,
  ...catalog.Operations,
  ...catalog.Identity,
  ...catalog.Library,
  ...catalog.Lifecycle
}

const examples: Record<IllustrationName, string> = {
  Projects: "Group related tasks and documents in a project.",
  Documents: "Documents you open or create will appear here.",
  Views: "Save a set of filters to use it again.",
  Storage: "Upload a file to start using this bucket.",
  Inbox: "New notifications will appear here.",
  Activity: "Changes to your workspace will appear here.",
  Search: "Try another name or remove a filter.",
  Deployments: "Connect a repository to deploy your first service.",
  Workflows: "Create a workflow to run a task on a schedule.",
  Access: "Invite someone to give them access to this workspace.",
  Logs: "Run a service to see its output.",
  Connections: "Connect an account to use it across your apps.",
  Analytics: "Charts will appear after the first event arrives.",
  Backups: "Set a schedule to create your first backup.",
  Calendar: "Scheduled tasks will appear here.",
  Terminal: "Start a session to run commands.",
  Servers: "Register a host to monitor its health and available capacity.",
  Compute: "Compare CPU and memory usage before resizing a service.",
  Containers: "Review running containers and their resource limits.",
  Network: "Inspect the services that can reach this private network.",
  Domains: "Add a DNS record to verify your custom domain.",
  Cache: "Check the hit rate before clearing cached responses.",
  Queue: "Inspect waiting jobs and retry failed deliveries.",
  Volumes: "This volume stores the service’s persistent files.",
  Replicas: "Compare replica lag before switching the primary database.",
  Regions: "Select a region close to the people using this app.",
  Routing: "Choose which service receives requests for this hostname.",
  Bandwidth: "Review incoming and outgoing traffic for this month.",
  Monitoring: "Choose a health endpoint and how often to check it.",
  Metrics: "Pin a metric to your dashboard.",
  Traces: "Follow a request through the API, workers and database.",
  Alerts: "Choose where to send notifications when a check fails.",
  Incidents: "Review the impact and assign someone to investigate.",
  Uptime: "All monitored endpoints responded to the latest check.",
  Latency: "Compare response times across regions.",
  Events: "Inspect recent changes and their delivery status.",
  Schedules: "Choose a time zone and preview the next three runs.",
  Releases: "Review the changes before promoting this build.",
  Rollback: "Restore the previous deployment and keep the current logs.",
  Builds: "The build log will be available when this step finishes.",
  Passkeys: "Register a passkey on this device.",
  Sessions: "Review which devices have access to your workspace.",
  Permissions: "Choose what this account can read and change.",
  Secrets: "Add an encrypted value to this environment.",
  Verified: "This device is ready to use.",
  Invites: "Choose a role and an expiry date before sending an invitation.",
  Audit: "Review access changes and who approved them.",
  Encryption: "Choose a key for this storage volume.",
  Recovery: "Save your recovery codes somewhere safe.",
  Firewall: "Review network rules before applying them.",
  Tokens: "Choose a scope and expiration for this API token.",
  People: "Manage the people who can open this app.",
  Folders: "Select a destination for the selected files.",
  Photos: "Import photos from a device or a shared album.",
  Video: "Choose playback quality and captions.",
  Audio: "Trim a recording or start a transcript.",
  Sharing: "Review who can open this link.",
  Uploads: "Keep this tab open until the transfer finishes.",
  Downloads: "Your export is ready to download.",
  Notes: "Start with a blank page or a meeting template.",
  Sheets: "Choose a delimiter and preview the first rows.",
  Slides: "Choose a template for your presentation.",
  Sites: "Preview the site before publishing it.",
  Archive: "Choose which files to extract.",
  Welcome: "Set up your workspace and connect your first app.",
  Setup: "Review your default region, language and time zone.",
  Migration: "Compare record counts before switching databases.",
  Sync: "Changes from your other devices are being applied.",
  Processing: "You can leave this page while the job runs.",
  Complete: "Your changes are live. You can close this tab.",
  Maintenance: "Scheduled maintenance is in progress.",
  Offline: "Reconnect to sync your local changes.",
  Paused: "Resume the schedule to run future jobs.",
  Failed: "Review the error log before retrying.",
  Quota: "Review storage usage to free up space.",
  Billing: "Review this month’s usage before downloading the invoice."
}

const readings: Partial<Record<IllustrationName, { readonly label: string; readonly value: number }>> = {
  Quota: { label: "Storage used", value: 82 },
  Compute: { label: "CPU usage", value: 24 },
  Bandwidth: { label: "Monthly transfer", value: 59 },
  Cache: { label: "Memory used", value: 38 },
  Volumes: { label: "Disk usage", value: 63 }
}

const tasks: Partial<Record<IllustrationName, string>> = {
  Sync: "Syncing files",
  Migration: "Migrating records",
  Processing: "Generating preview",
  Backups: "Creating snapshot",
  Deployments: "Deploying service",
  Builds: "Building image",
  Uploads: "Uploading files",
  Setup: "Setting up workspace"
}

/**
 * Renders the Illustrations page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function IllustrationPage() {
  const sample = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  const [selected, select] = useState<IllustrationName>("Quota")

  const groups = Object.entries(catalog).map(([group, art]) => ({
    group,
    names: (Object.keys(art) as Array<IllustrationName>).filter((name) =>
      (group + " " + name + " " + examples[name]).toLowerCase().includes(query.trim().toLowerCase())
    )
  })).filter(({ names }) => names.length > 0)
  const reading = readings[selected]
  const task = tasks[selected]
  const compact = selected in catalog.Lifecycle || selected in catalog.Identity
  const Selected = drawings[selected]
  const source = Object.entries(catalog).find(([, art]) => selected in art)![0].toLowerCase()
  // The import follows the selected drawing, so this snippet is built rather than written out.
  const drawing = `import { Illustration${selected} } from "@envoyos/ui/illustrations/${source}"`

  return (
    <>
      <Preview height="lg">
        <div ref={sample} aria-live="polite" className="scroll-mt-20 w-full max-w-[388px]">
          {reading || task ?
            (
              <div className="grid gap-4 rounded-xl border border-hairline p-5">
                <div className="flex items-center gap-4">
                  <Selected className="size-16" />
                  <div>
                    <h3 className="text-[15px] font-medium">{selected}</h3>
                    <p className="mt-1 text-[13px] text-fg-muted">{examples[selected]}</p>
                  </div>
                </div>
                {reading
                  ? <Meter label={reading.label} value={reading.value} />
                  : <Progress label={task} value={64} showValue />}
              </div>
            ) :
            compact
            ? (
              <div className="flex flex-col items-center gap-2 text-center">
                <Selected className="mb-2" />
                <h3 className="text-[15px] font-medium">{selected}</h3>
                <p className="max-w-72 text-[13px] text-fg-muted">{examples[selected]}</p>
              </div>
            )
            : <Empty illustration={<Selected />} title={selected} description={examples[selected]} className="py-2" />}
        </div>
      </Preview>
      <CodeBlock code={drawing} />
      <SearchField
        value={query}
        aria-label="Search illustrations"
        placeholder="Search illustrations and uses"
        onValueChange={setQuery}
      />
      {!groups.length && <p role="status" className="text-sm text-fg-muted">No matching illustrations</p>}
      {groups.map(({ group, names }) => (
        <Section key={group} title={group}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {names.map((name) => {
              const Drawing = drawings[name]

              return (
                <button
                  type="button"
                  key={name}
                  aria-pressed={selected === name}
                  onClick={() => {
                    select(name)
                    sample.current?.scrollIntoView({ block: "nearest" })
                  }}
                  className="group flex flex-col items-center gap-3 rounded-xl border border-transparent py-5 text-xs font-medium text-fg-muted transition-colors hover:border-border hover:text-ink focus-ring aria-pressed:border-accent-400"
                >
                  <Drawing className="motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5" />
                  {name}
                </button>
              )
            })}
          </div>
        </Section>
      ))}

      <Section title="In an empty state">
        <Preview code={emptyStateSource}>
          <EmptyState />
        </Preview>
      </Section>

      <Section title="Beside a reading">
        <Preview code={withMeterSource}>
          <WithMeter />
        </Preview>
      </Section>

      <Section title="Beside a running task">
        <Preview code={withProgressSource}>
          <WithProgress />
        </Preview>
      </Section>

      <Section title="Compact">
        <Preview code={compactSource}>
          <Compact />
        </Preview>
      </Section>
    </>
  )
}
