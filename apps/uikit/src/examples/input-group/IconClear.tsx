/**
 * Input group example: a search input with a leading icon and a clear button that filters a list.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { FolderIcon, SearchIcon } from "@envoyos/ui/icons"
import { InputGroup, InputGroupInput, InputIcon } from "@envoyos/ui/input"
import { Item, ItemGroup } from "@envoyos/ui/item"
import { InputClear } from "@envoyos/ui/search-field"

const PROJECTS = [
  { id: "prj_1", name: "Website", description: "Marketing site and docs", members: 6 },
  { id: "prj_2", name: "Mobile app", description: "iOS and Android clients", members: 4 },
  { id: "prj_3", name: "Design system", description: "Tokens, components and design guidelines", members: 8 },
  { id: "prj_4", name: "Billing", description: "Plans, invoices and payment flows", members: 3 }
] as const

/**
 * A search input with a leading icon and a clear button that filters a list.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function IconClear() {
  const [query, setQuery] = useState("design")

  const needle = query.trim().toLowerCase()
  const matches = PROJECTS.filter((project) => `${project.name} ${project.description}`.toLowerCase().includes(needle))

  return (
    <div className="flex w-full max-w-96 flex-col gap-3">
      <InputGroup>
        <InputIcon>
          <SearchIcon aria-hidden="true" />
        </InputIcon>
        <InputGroupInput
          value={query}
          onValueChange={(value) => setQuery(value)}
          placeholder="Search projects"
          aria-label="Search projects"
        />
        <InputClear />
      </InputGroup>
      <p aria-live="polite" className="px-1 text-[13px] text-fg-subtle">
        {matches.length === 1 ? "1 project" : `${matches.length} projects`}
      </p>
      {matches.length === 0 ?
        <p className="rounded-xl bg-field px-4 py-6 text-center text-sm text-fg-muted">No projects match “{query}”</p> :
        (
          <ItemGroup>
            {matches.map((project) => (
              <Item
                key={project.id}
                size="sm"
                media={<FolderIcon aria-hidden="true" className="size-5 text-icon" />}
                title={project.name}
                description={project.description}
                actions={<span className="text-[13px] text-fg-subtle tabular-nums">{project.members} members</span>}
              />
            ))}
          </ItemGroup>
        )}
    </div>
  )
}
