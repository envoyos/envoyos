/**
 * Segmented control example: filter a project list by status.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { FolderIcon } from "@envoyos/ui/icons"
import { MorphHeight } from "@envoyos/ui/morph"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Status, statusKindOf } from "@envoyos/ui/status"

const PROJECTS = [
  { id: "prj_1", name: "Website", status: "active" },
  { id: "prj_2", name: "Mobile app", status: "active" },
  { id: "prj_3", name: "Design system", status: "active" },
  { id: "prj_4", name: "Billing", status: "paused" },
  { id: "prj_5", name: "Analytics", status: "active" },
  { id: "prj_6", name: "Legacy API", status: "archived" }
] as const

const FILTERS = ["all", "active", "paused", "archived"] as const

type Filter = (typeof FILTERS)[number]

/**
 * Filter a project list by status.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function StatusFilter() {
  const [filter, setFilter] = useState<Filter>("all")

  const shown = filter === "all" ? PROJECTS : PROJECTS.filter((project) => project.status === filter)

  const change = (value: string | null) => {
    setFilter(FILTERS.find((item) => item === value) ?? "all")
  }

  return (
    <div className="flex w-full max-w-[440px] flex-col items-center gap-4">
      <SegmentedControl value={filter} onValueChange={change} aria-label="Project status">
        {FILTERS.map((item) => (
          <SegmentedControlItem key={item} value={item} className="capitalize">
            {item}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <MorphHeight className="w-full rounded-lg bg-bg shadow-hairline">
        <ul aria-live="polite" className="[&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)]">
          {shown.map((project) => (
            <li key={project.id} className="flex h-12 items-center gap-3 px-4">
              <FolderIcon aria-hidden="true" className="size-[18px] shrink-0 text-icon" />
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{project.name}</span>
              <Status pill kind={statusKindOf(project.status)}>
                <span className="capitalize">{project.status}</span>
              </Status>
            </li>
          ))}
        </ul>
      </MorphHeight>
    </div>
  )
}
