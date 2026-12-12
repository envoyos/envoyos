import { useRef, useState } from "react"

import { Empty } from "@envoyos/ui/empty"
import { Illustration, type IllustrationName, illustrations } from "@envoyos/ui/illustration"

import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Illustrations",
  group: "Basics",
  order: 6,
  lead: "Select a drawing to preview it in an empty state."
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
  Terminal: "Start a session to run commands."
}

export default function IllustrationPage() {
  const sample = useRef<HTMLDivElement>(null)
  const [selected, select] = useState<IllustrationName>("Projects")

  return (
    <>
      <Preview
        height="lg"
        code={`import { Empty } from "@envoyos/ui/empty"\nimport { Illustration } from "@envoyos/ui/illustration"\n\n<Illustration name="${selected}" />\n<Empty illustration="${selected}" title="${selected}" description="${
          examples[selected]
        }" />`}
      >
        <div ref={sample} aria-live="polite" className="scroll-mt-20 w-full max-w-[388px]">
          <Empty illustration={selected} title={selected} description={examples[selected]} className="py-2" />
        </div>
      </Preview>
      <Section title="Library">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(illustrations) as Array<IllustrationName>).map((name) => (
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
              <Illustration
                name={name}
                className="motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5"
              />
              {name}
            </button>
          ))}
        </div>
      </Section>
    </>
  )
}
