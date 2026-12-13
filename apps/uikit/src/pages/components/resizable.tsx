import { useCallback, useState } from "react"

import { Avatar, AvatarGroup } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { FolderIcon, PlayIcon, TerminalIcon } from "@envoyos/ui/icons"
import { Resizable, ResizableHandle, ResizablePanel } from "@envoyos/ui/resizable"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, type Project, PROJECTS, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Resizable",
  group: "Layout",
  order: 4,
  lead: "Panels the reader can drag to resize.",
  uses: ["@ui-sdk/react/resizable"]
}

const LISTED = PROJECTS.slice(0, 5)

const STATUS_TONE = { active: "live", paused: "paused", archived: "neutral" } as const

function ProjectButton({
  project,
  selected,
  onSelect
}: {
  readonly project: Project
  readonly selected: boolean
  readonly onSelect: (id: string) => void
}) {
  const select = useCallback(() => onSelect(project.id), [onSelect, project.id])
  return (
    <button
      type="button"
      onClick={select}
      aria-pressed={selected}
      className="flex h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[15px] text-fg-muted transition-colors hover:bg-hover hover:text-fg focus-ring aria-pressed:bg-pressed aria-pressed:font-medium aria-pressed:text-fg"
    >
      <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
      <span className="truncate">{project.name}</span>
    </button>
  )
}

function Workspace() {
  const [selectedId, setSelectedId] = useState("prj_1")
  const project = LISTED.find((item) => item.id === selectedId) ?? (LISTED[0] as Project)
  const members = TEAM.slice(0, project.members)
  return (
    <Resizable>
      <ResizablePanel defaultSize={35} minSize={20}>
        <nav aria-label="Projects" className="flex h-full flex-col gap-0.5 p-2">
          <span className="truncate px-2.5 pt-1 pb-2 text-[13px] font-medium text-fg-subtle">Projects</span>
          {LISTED.map((item) => (
            <ProjectButton key={item.id} project={item} selected={item.id === selectedId} onSelect={setSelectedId} />
          ))}
        </nav>
      </ResizablePanel>
      <ResizableHandle aria-label="Resize sidebar" />
      <ResizablePanel minSize={30}>
        <div className="flex h-full min-w-0 flex-col gap-3 overflow-auto bg-bg-2/50 p-4 wrap-anywhere">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate text-[17px] font-semibold">{project.name}</span>
            <Badge tone={STATUS_TONE[project.status]} dot>
              {project.status === "active" ? "Active" : project.status === "paused" ? "Paused" : "Archived"}
            </Badge>
          </div>
          <span className="text-fg-muted">{project.description}</span>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
            <AvatarGroup max={3} size="sm">
              {members.map((member) => (
                <Avatar key={member.username} name={member.name} src={avatar(member.username)} size="sm" />
              ))}
            </AvatarGroup>
            <span className="text-sm text-fg-muted">Updated {project.updated}</span>
          </div>
        </div>
      </ResizablePanel>
    </Resizable>
  )
}

const BUILD_LOG = [
  "Resolving 318 modules",
  "Compiling TypeScript",
  "Bundling 4 entry points",
  "Build finished in 42s, 0 warnings"
] as const

function Build() {
  const [runs, setRuns] = useState(1)
  const rebuild = useCallback(() => setRuns((value) => value + 1), [])
  return (
    <Resizable orientation="vertical">
      <ResizablePanel defaultSize={55}>
        <div className="flex h-full flex-col items-center justify-center gap-3 p-4">
          <span className="font-medium">Website preview</span>
          <Button variant="secondary" onClick={rebuild}>
            <PlayIcon aria-hidden="true" />
            Rebuild
          </Button>
        </div>
      </ResizablePanel>
      <ResizableHandle aria-label="Resize preview" />
      <ResizablePanel minSize={20}>
        <div className="flex h-full flex-col gap-1 overflow-auto bg-bg-2 p-4 font-mono text-[13px] text-fg-muted">
          <span className="flex items-center gap-2 font-sans text-[13px] font-medium text-fg-subtle">
            <TerminalIcon aria-hidden="true" className="size-4" />
            Build {runs}
          </span>
          {BUILD_LOG.map((line) => <span key={`${runs}-${line}`}>{line}</span>)}
        </div>
      </ResizablePanel>
    </Resizable>
  )
}

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Resizable: side by side or stacked."
  },
  {
    name: "autoSaveId",
    type: "string",
    description: "Resizable: remember the layout between visits."
  },
  {
    name: "defaultSize / minSize / maxSize",
    type: "number | string",
    description: "ResizablePanel: percent or a unit."
  },
  {
    name: "collapsible / collapsedSize",
    type: "boolean / number",
    description: "ResizablePanel: collapse past half the minimum."
  }
] as const

export default function ResizablePage() {
  return (
    <>
      <Section title="Horizontal">
        <Preview
          height="lg"
          code={`<Resizable>\n  <ResizablePanel defaultSize={35} />\n  <ResizableHandle aria-label="Resize" />\n  <ResizablePanel />\n</Resizable>`}
        >
          <div className="h-64 w-full max-w-[560px] overflow-hidden rounded-xl bg-bg shadow-hairline">
            <Workspace />
          </div>
        </Preview>
      </Section>

      <Section title="Vertical">
        <Preview height="lg" code={`<Resizable orientation="vertical">…</Resizable>`}>
          <div className="h-72 w-full max-w-[420px] overflow-hidden rounded-xl bg-bg shadow-hairline">
            <Build />
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
