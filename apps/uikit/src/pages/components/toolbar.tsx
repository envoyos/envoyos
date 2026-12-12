import { type ChangeEvent, type MouseEvent, useCallback, useMemo, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import {
  ArrowDownAZIcon,
  DownloadIcon,
  FilterIcon,
  LayoutGridIcon,
  ListIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  ShareIcon
} from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarInput,
  ToolbarLink,
  ToolbarSeparator,
  ToolbarToggle
} from "@envoyos/ui/toolbar"

import { copyText } from "../../docs/clipboard.ts"
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, type Project, PROJECTS } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Toolbar",
  group: "Navigation",
  order: 5,
  lead: "A strip of related controls with one tab stop.",
  uses: ["@ui-sdk/react/toolbar", "@ui-sdk/react/toggle"]
}

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which arrow keys move between items."
  },
  { name: "loop", type: "boolean", description: "Whether arrow keys wrap around." },
  { name: "disabled", type: "boolean", description: "On the toolbar, a group or an item." },
  {
    name: "ToolbarToggle",
    type: "component",
    description: "Holds the pressed layer while on; joins arrow-key navigation."
  }
] as const

const STATUS_TONE = { active: "live", paused: "paused", archived: "neutral" } as const

function ProjectsToolbar() {
  const [view, setView] = useState<"list" | "grid">("list")
  const [query, setQuery] = useState("")
  const [byName, setByName] = useState(false)
  const [activeOnly, setActiveOnly] = useState(false)
  const [projects, setProjects] = useState<ReadonlyArray<Project>>(PROJECTS)

  // Exactly one view is always pressed: pressing the pressed one again keeps it.
  const showList = useCallback((pressed: boolean) => {
    if (pressed) {
      setView("list")
    }
  }, [])
  const showGrid = useCallback((pressed: boolean) => {
    if (pressed) {
      setView("grid")
    }
  }, [])
  const filter = useCallback((event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value), [])
  const addProject = useCallback(() => {
    setProjects((list) => [
      {
        id: `prj_new_${list.length}`,
        name: `Untitled project ${list.length - PROJECTS.length + 1}`,
        description: "Just created",
        owner: "rauchg",
        status: "active",
        updated: "Just now",
        members: 1
      },
      ...list
    ])
  }, [])

  const needle = query.trim().toLowerCase()
  const shown = useMemo(() => {
    const matching = projects.filter((project) =>
      project.name.toLowerCase().includes(needle) && (!activeOnly || project.status === "active")
    )
    return byName ? matching.toSorted((a, b) => a.name.localeCompare(b.name)) : matching
  }, [activeOnly, byName, needle, projects])
  const exportRows = useCallback(() => toast.success(`Exported ${shown.length} projects as CSV`), [shown.length])

  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <Toolbar aria-label="Projects" className="self-center">
        <ToolbarGroup aria-label="View">
          <ToolbarToggle aria-label="List" pressed={view === "list"} onPressedChange={showList}>
            <ListIcon aria-hidden="true" />
          </ToolbarToggle>
          <ToolbarToggle aria-label="Grid" pressed={view === "grid"} onPressedChange={showGrid}>
            <LayoutGridIcon aria-hidden="true" />
          </ToolbarToggle>
        </ToolbarGroup>
        <ToolbarSeparator />
        <ToolbarInput placeholder="Filter" aria-label="Filter projects" value={query} onChange={filter} />
        <ToolbarSeparator />
        <ToolbarToggle aria-label="Sort by name" pressed={byName} onPressedChange={setByName}>
          <ArrowDownAZIcon aria-hidden="true" />
        </ToolbarToggle>
        <ToolbarToggle aria-label="Active only" pressed={activeOnly} onPressedChange={setActiveOnly}>
          <FilterIcon aria-hidden="true" />
        </ToolbarToggle>
        <ToolbarButton
          aria-label={shown.length === 0 ? "Export, nothing to export" : "Export CSV"}
          disabled={shown.length === 0}
          onClick={exportRows}
        >
          <DownloadIcon aria-hidden="true" />
        </ToolbarButton>
        <ToolbarSeparator />
        <ToolbarButton className="bg-ink text-on-ink hover:bg-ink-hover hover:text-on-ink" onClick={addProject}>
          <PlusIcon aria-hidden="true" />
          New
        </ToolbarButton>
      </Toolbar>

      {shown.length === 0 ?
        (
          <p className="flex h-24 items-center justify-center rounded-xl text-sm text-fg-muted shadow-hairline">
            No projects match “{query.trim()}”
          </p>
        ) :
        (
          <ul
            className={view === "grid" ?
              "grid grid-cols-2 gap-2 sm:grid-cols-3" :
              "overflow-hidden rounded-xl shadow-hairline"}
          >
            {shown.map((project) => (
              <li
                key={project.id}
                className={view === "grid" ?
                  "flex flex-col gap-2 rounded-xl bg-bg-2 p-3 shadow-hairline" :
                  "flex h-12 items-center gap-3 px-3 text-sm [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"}
              >
                <span className="flex items-center gap-2">
                  <Avatar size="xs" name={project.owner} src={avatar(project.owner)} />
                  <span className="truncate text-sm font-medium">{project.name}</span>
                </span>
                <span
                  className={view === "grid"
                    ? "flex items-center justify-between gap-2"
                    : "ms-auto flex items-center gap-3"}
                >
                  <Badge size="sm" tone={STATUS_TONE[project.status]} className="capitalize">
                    {project.status}
                  </Badge>
                  <span className="text-[13px] text-fg-subtle">{project.updated}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}

function ShareRail() {
  const [paused, setPaused] = useState(false)
  const share = useCallback(async () => {
    await copyText(
      "https://app.example.com/p/website",
      () => toast.success("Link copied", { description: "app.example.com/p/website" })
    )
  }, [])
  const togglePause = useCallback((pressed: boolean) => {
    setPaused(pressed)
    toast(pressed ? "Deployments paused" : "Deployments resumed")
  }, [])
  const exportCsv = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    toast.success("Exported the Website project as CSV")
  }, [])
  return (
    <Toolbar orientation="vertical" aria-label="Project actions">
      <ToolbarButton aria-label="Copy share link" onClick={share}>
        <ShareIcon aria-hidden="true" />
      </ToolbarButton>
      <ToolbarToggle
        aria-label={paused ? "Resume deployments" : "Pause deployments"}
        pressed={paused}
        onPressedChange={togglePause}
      >
        {paused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
      </ToolbarToggle>
      <ToolbarSeparator />
      <ToolbarLink href="#vertical" aria-label="Export CSV" onClick={exportCsv}>
        <DownloadIcon aria-hidden="true" />
      </ToolbarLink>
    </Toolbar>
  )
}

export default function ToolbarPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          height="lg"
          code={`<Toolbar aria-label="Projects">
  <ToolbarGroup aria-label="View">
    <ToolbarToggle aria-label="List" pressed={view === "list"} onPressedChange={showList}><ListIcon /></ToolbarToggle>
    <ToolbarToggle aria-label="Grid" pressed={view === "grid"} onPressedChange={showGrid}><LayoutGridIcon /></ToolbarToggle>
  </ToolbarGroup>
  <ToolbarSeparator />
  <ToolbarInput placeholder="Filter" aria-label="Filter projects" value={query} onChange={filter} />
  <ToolbarSeparator />
  <ToolbarToggle aria-label="Sort by name" pressed={byName} onPressedChange={setByName}><ArrowDownAZIcon /></ToolbarToggle>
  <ToolbarButton aria-label="Export CSV" onClick={exportRows}><DownloadIcon /></ToolbarButton>
  <ToolbarSeparator />
  <ToolbarButton onClick={addProject}><PlusIcon /> New</ToolbarButton>
</Toolbar>`}
        >
          <ProjectsToolbar />
        </Preview>
      </Section>

      <Section title="Vertical">
        <Preview
          height="lg"
          code={`<Toolbar orientation="vertical" aria-label="Project actions">…</Toolbar>`}
        >
          <ShareRail />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">
          Give icon-only items an aria-label, and the toolbar one that names what it acts on.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
