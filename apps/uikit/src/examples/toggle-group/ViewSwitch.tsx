/**
 * Toggle group example: a controlled grid and list switch for a project list.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { LayoutGridIcon, ListIcon } from "@envoyos/ui/icons"
import { ToggleGroup, ToggleGroupItem } from "@envoyos/ui/toggle-group"

const PROJECTS = [
  { id: "prj_1", name: "Website", description: "Marketing site and docs", owner: "Jonah Pierce", members: 6 },
  { id: "prj_2", name: "Mobile app", description: "iOS and Android", owner: "Tomás Reyes", members: 4 },
  { id: "prj_3", name: "Design system", description: "Tokens and components", owner: "Mira Okafor", members: 5 },
  { id: "prj_4", name: "Billing", description: "Plans, invoices and payments", owner: "Elena Petrova", members: 3 }
] as const

/**
 * A controlled grid and list switch for a project list.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ViewSwitch() {
  const [view, setView] = useState<Array<string>>(["grid"])

  const grid = view.includes("grid")

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px] font-semibold">Projects</span>
        {/* deselectable={false} keeps one view pressed, so the list always has a layout. */}
        <ToggleGroup variant="outline" value={view} onValueChange={setView} deselectable={false} aria-label="View">
          <ToggleGroupItem value="grid">
            <LayoutGridIcon aria-hidden="true" />
            Grid
          </ToggleGroupItem>
          <ToggleGroupItem value="list">
            <ListIcon aria-hidden="true" />
            List
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <ul className={grid ? "grid grid-cols-2 gap-2" : "overflow-hidden rounded-xl shadow-hairline"}>
        {PROJECTS.map((project) =>
          grid ?
            (
              <li key={project.id} className="flex flex-col gap-3 rounded-xl bg-bg-2 p-3 shadow-hairline">
                <Avatar size="sm" name={project.owner} />
                <span className="flex flex-col">
                  <span className="text-sm font-semibold">{project.name}</span>
                  <span className="truncate text-[13px] text-fg-muted">{project.description}</span>
                </span>
              </li>
            ) :
            (
              <li
                key={project.id}
                className="flex h-12 items-center gap-3 px-3 text-sm [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <Avatar size="xs" name={project.owner} />
                <span className="font-medium">{project.name}</span>
                <span className="ms-auto text-[13px] text-fg-subtle">{project.members} members</span>
              </li>
            )
        )}
      </ul>
    </div>
  )
}
