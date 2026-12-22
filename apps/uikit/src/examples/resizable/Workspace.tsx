/**
 * Resizable example: a project list beside the selected project, with a handle between them.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar, AvatarGroup } from "@envoyos/ui/avatar"
import { FolderIcon } from "@envoyos/ui/icons"
import { Resizable, ResizableHandle, ResizablePanel } from "@envoyos/ui/resizable"
import { Status, statusKindOf } from "@envoyos/ui/status"

const PROJECTS = [
  {
    id: "website",
    name: "Website",
    description: "Marketing site and docs",
    status: "Active",
    updated: "Mar 12",
    members: ["Ana Silva", "Mira Okafor", "Priya Nair", "Tomás Reyes"]
  },
  {
    id: "mobile",
    name: "Mobile app",
    description: "iOS and Android clients",
    status: "Active",
    updated: "Mar 11",
    members: ["Tomás Reyes", "Leila Haddad"]
  },
  {
    id: "billing",
    name: "Billing",
    description: "Plans, invoices and usage",
    status: "Paused",
    updated: "Mar 4",
    members: ["Ana Silva", "Elena Petrova", "Rafael Costa"]
  },
  {
    id: "legacy-api",
    name: "Legacy API",
    description: "v1 endpoints",
    status: "Archived",
    updated: "Jan 28",
    members: ["Leila Haddad", "Sofia Lindqvist"]
  }
] as const

/**
 * A project list beside the selected project, with a handle between them.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Workspace() {
  const [selected, setSelected] = useState<(typeof PROJECTS)[number]>(PROJECTS[0])

  return (
    <div className="h-64 w-full max-w-[560px] overflow-hidden rounded-xl bg-bg shadow-hairline">
      <Resizable>
        <ResizablePanel defaultSize={35} minSize={20}>
          <nav aria-label="Projects" className="flex h-full flex-col gap-0.5 p-2">
            <span className="truncate px-2.5 pt-1 pb-2 text-[13px] font-medium text-fg-subtle">Projects</span>
            {PROJECTS.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => setSelected(project)}
                aria-pressed={project.id === selected.id}
                className="flex h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[15px] text-fg-muted transition-colors hover:bg-hover hover:text-fg focus-ring aria-pressed:bg-pressed aria-pressed:font-medium aria-pressed:text-fg"
              >
                <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
                <span className="truncate">{project.name}</span>
              </button>
            ))}
          </nav>
        </ResizablePanel>
        <ResizableHandle aria-label="Resize sidebar" />
        <ResizablePanel minSize={30}>
          <div className="flex h-full min-w-0 flex-col gap-3 overflow-auto bg-bg-2/50 p-4 wrap-anywhere">
            <div className="flex items-center justify-between gap-3">
              <span className="truncate text-[17px] font-semibold">{selected.name}</span>
              <Status kind={statusKindOf(selected.status)} pill>{selected.status}</Status>
            </div>
            <span className="text-fg-muted">{selected.description}</span>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
              <AvatarGroup max={3} size="sm">
                {selected.members.map((name) => <Avatar key={name} name={name} size="sm" />)}
              </AvatarGroup>
              <span className="text-sm text-fg-muted">Updated {selected.updated}</span>
            </div>
          </div>
        </ResizablePanel>
      </Resizable>
    </div>
  )
}
