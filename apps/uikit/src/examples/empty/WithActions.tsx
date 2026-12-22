/**
 * Empty example: an illustrated empty state whose actions create or import the first projects.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { FolderIcon, PlusIcon, UploadIcon } from "@envoyos/ui/icons"
import { IllustrationProjects } from "@envoyos/ui/illustrations/workspace"
import { toast } from "@envoyos/ui/toast"

interface Project {
  readonly id: string
  readonly name: string
  readonly description: string
}

const IMPORTED: ReadonlyArray<Project> = [
  { id: "prj_1", name: "Website", description: "Marketing site and docs" },
  { id: "prj_2", name: "Mobile app", description: "iOS and Android" },
  { id: "prj_3", name: "Design system", description: "Tokens and components" }
]

/**
 * An illustrated empty state whose actions create or import the first projects.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithActions() {
  const [projects, setProjects] = useState<ReadonlyArray<Project>>([])

  const create = () => {
    setProjects((list) => [
      ...list,
      { id: `new-${list.length}`, name: `Untitled project ${list.length + 1}`, description: "Just created" }
    ])
    toast.success("Project created")
  }

  // Returning the promise keeps the button pending until the import finishes.
  const importProjects = () =>
    new Promise((resolve) => setTimeout(resolve, 1200)).then(() => {
      setProjects(IMPORTED)
      toast.success("3 projects imported", { description: "From the Acme Inc. export." })
    })

  if (projects.length === 0) {
    return (
      <Empty
        illustration={<IllustrationProjects />}
        title="Projects"
        description="Group related tasks and documents in a project."
        actions={
          <>
            <Button onClick={create}>
              <PlusIcon aria-hidden="true" />
              New project
            </Button>
            <Button variant="secondary" onClick={importProjects}>
              <UploadIcon aria-hidden="true" />
              Import
            </Button>
          </>
        }
      />
    )
  }

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <ul className="overflow-hidden rounded-lg bg-bg shadow-card">
        {projects.map((project) => (
          <li
            key={project.id}
            className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <FolderIcon aria-hidden="true" className="size-[18px] shrink-0 text-icon" />
            <span className="min-w-0 flex-1 truncate font-medium">{project.name}</span>
            <span className="shrink-0 truncate text-sm text-fg-muted">{project.description}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-2">
        <Button variant="secondary" onClick={create}>
          <PlusIcon aria-hidden="true" />
          New project
        </Button>
        <Button variant="ghost" onClick={() => setProjects([])}>
          Clear all
        </Button>
      </div>
    </div>
  )
}
