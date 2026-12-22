/**
 * Toolbar example: one toolbar that switches the view, filters, sorts, exports and adds projects.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { ArrowDownAZIcon, DownloadIcon, FilterIcon, LayoutGridIcon, ListIcon, PlusIcon } from "@envoyos/ui/icons"
import { statusKindOf, toneOf } from "@envoyos/ui/status"
import { toast } from "@envoyos/ui/toast"
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarInput,
  ToolbarSeparator,
  ToolbarToggle
} from "@envoyos/ui/toolbar"

interface Project {
  readonly id: string
  readonly name: string
  readonly owner: string
  readonly status: "active" | "paused" | "archived"
}

const PROJECTS: ReadonlyArray<Project> = [
  { id: "prj_1", name: "Website", owner: "Jonah Pierce", status: "active" },
  { id: "prj_2", name: "Mobile app", owner: "Tomás Reyes", status: "active" },
  { id: "prj_3", name: "Design system", owner: "Priya Nair", status: "active" },
  { id: "prj_4", name: "Billing", owner: "Ana Silva", status: "paused" },
  { id: "prj_5", name: "Analytics", owner: "Kenji Watanabe", status: "active" },
  { id: "prj_6", name: "Legacy API", owner: "Leila Haddad", status: "archived" }
]

/**
 * One toolbar that switches the view, filters, sorts, exports and adds projects.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ProjectsToolbar() {
  const [view, setView] = useState<"list" | "grid">("list")
  const [query, setQuery] = useState("")
  const [byName, setByName] = useState(false)
  const [activeOnly, setActiveOnly] = useState(false)
  const [projects, setProjects] = useState(PROJECTS)

  const needle = query.trim().toLowerCase()
  const matching = projects.filter((project) =>
    project.name.toLowerCase().includes(needle) && (!activeOnly || project.status === "active")
  )
  const shown = byName ? matching.toSorted((a, b) => a.name.localeCompare(b.name)) : matching

  const addProject = () => {
    const number = projects.length - PROJECTS.length + 1

    setProjects([
      { id: `prj_new_${number}`, name: `Untitled project ${number}`, owner: "Ana Silva", status: "active" },
      ...projects
    ])
  }

  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <Toolbar aria-label="Projects" className="self-center">
        <ToolbarGroup aria-label="View">
          {/* Exactly one view is always pressed: pressing the pressed one again keeps it. */}
          <ToolbarToggle
            aria-label="List"
            pressed={view === "list"}
            onPressedChange={(pressed) => {
              if (pressed) setView("list")
            }}
          >
            <ListIcon aria-hidden="true" />
          </ToolbarToggle>
          <ToolbarToggle
            aria-label="Grid"
            pressed={view === "grid"}
            onPressedChange={(pressed) => {
              if (pressed) setView("grid")
            }}
          >
            <LayoutGridIcon aria-hidden="true" />
          </ToolbarToggle>
        </ToolbarGroup>
        <ToolbarSeparator />
        <ToolbarInput
          placeholder="Filter"
          aria-label="Filter projects"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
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
          onClick={() => toast.success(`Exported ${shown.length} projects as CSV`)}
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
                  <Avatar size="xs" name={project.owner} />
                  <span className="truncate text-sm font-medium">{project.name}</span>
                </span>
                <span className={view === "grid" ? "flex items-center justify-between gap-2" : "ms-auto"}>
                  <Badge size="sm" tone={toneOf(statusKindOf(project.status))} className="capitalize">
                    {project.status}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}
