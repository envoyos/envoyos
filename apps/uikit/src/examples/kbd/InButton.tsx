/**
 * Kbd example: a search button that shows the key that opens it.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList
} from "@envoyos/ui/command"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import { FolderIcon, SearchIcon } from "@envoyos/ui/icons"
import { Kbd } from "@envoyos/ui/kbd"
import { toast } from "@envoyos/ui/toast"

const PROJECTS = [
  { id: "website", name: "Website", description: "Marketing site and docs" },
  { id: "mobile", name: "Mobile app", description: "iOS and Android clients" },
  { id: "billing", name: "Billing", description: "Plans, invoices and usage" }
] as const

/**
 * A search button that shows the key that opens it.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InButton() {
  const [open, setOpen] = useState(false)

  const openProject = (name: string) => {
    setOpen(false)
    toast(`Opened ${name}`)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* A single key reads the same on every platform. For a modifier, show the hint through Tooltip shortcut. */}
      <DialogTrigger variant="soft" shortcut="/" className="w-64 justify-start text-fg-muted">
        <SearchIcon aria-hidden="true" />
        Search projects
        <Kbd size="sm" className="ml-auto">/</Kbd>
      </DialogTrigger>
      <DialogContent showClose={false} className="mt-[12vh] mb-auto w-[min(480px,calc(100%-2rem))]">
        <DialogTitle className="sr-only">Search projects</DialogTitle>
        <Command onAction={openProject} autoHighlight>
          <CommandInput aria-label="Search projects" placeholder="Search projects…" />
          <CommandEmpty>No projects match.</CommandEmpty>
          <CommandList>
            <CommandGroup>
              <CommandGroupLabel>Projects</CommandGroupLabel>
              {PROJECTS.map((project) => (
                <CommandItem key={project.id} value={project.name} icon={<FolderIcon aria-hidden="true" />}>
                  {project.name}
                  <span className="ms-auto text-[13px] font-normal text-fg-subtle">{project.description}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
