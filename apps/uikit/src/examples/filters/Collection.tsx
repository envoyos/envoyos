/**
 * Filters example: a task list with a status filter, an editable filter chip and display options.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { DisplayMenu, DisplayProperties, LayoutPicker, PropertyPicker, type ViewLayout } from "@envoyos/ui/display-menu"
import { DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from "@envoyos/ui/dropdown-menu"
import {
  AddFilterMenu,
  FilterChip,
  FilterChoices,
  FilterSummary,
  filterSurface,
  type MenuOption,
  ViewMenu
} from "@envoyos/ui/filter-menu"
import { Status, type StatusKind, StatusMark } from "@envoyos/ui/status"
import { ViewIcon } from "@envoyos/ui/view-icon"

const STATUSES = {
  progress: "In progress",
  planned: "Planned",
  completed: "Completed",
  backlog: "Backlog",
  canceled: "Canceled"
} as const

type TaskStatus = keyof typeof STATUSES

type Task = { readonly name: string; readonly status: TaskStatus; readonly team: string; readonly day: number }

const TASKS: ReadonlyArray<Task> = [
  { name: "Review changes", status: "progress", team: "Design", day: 10 },
  { name: "Prepare release", status: "planned", team: "Engineering", day: 12 },
  { name: "Check contrast", status: "completed", team: "Design", day: 7 },
  { name: "Archive old builds", status: "backlog", team: "Engineering", day: 14 },
  { name: "Replace icons", status: "canceled", team: "Design", day: 9 }
]

const STATUS_OPTIONS = Object.entries(STATUSES).map(([value, label]) => ({ value, label }))

const PROPERTIES = [{ value: "status", label: "Status" }, { value: "team", label: "Team" }]

const ORDERINGS = [{ value: "Default", label: "Default" }, { value: "Name", label: "Name" }]

const isTaskStatus = (value: string): value is TaskStatus => value in STATUSES

// A filter can hold a value the options no longer list, so it falls back to a neutral mark and the raw value.
const kindOf = (value: string): StatusKind => isTaskStatus(value) ? value : "neutral"

const labelOf = (value: string) => isTaskStatus(value) ? STATUSES[value] : value

const renderStatus = ({ value, label }: MenuOption) => <Status kind={kindOf(value)}>{label}</Status>

// A timeline always runs by date; the other layouts follow the chosen ordering.
const orderTasks = (tasks: ReadonlyArray<Task>, layout: ViewLayout, ordering: string) => {
  if (layout === "Timeline") return tasks.toSorted((a, b) => a.day - b.day)
  if (ordering === "Name") return tasks.toSorted((a, b) => a.name.localeCompare(b.name))

  return tasks
}

/**
 * A task list with a status filter, an editable filter chip and display options.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Collection() {
  const [selectedStatuses, setSelectedStatuses] = useState<ReadonlyArray<string>>(["progress", "planned"])

  const [excluded, setExcluded] = useState(false)

  const [hiddenProperties, setHiddenProperties] = useState<ReadonlyArray<string>>([])

  const [layout, setLayout] = useState<ViewLayout>("Table")

  const [ordering, setOrdering] = useState("Default")

  const changeStatuses = (next: ReadonlyArray<string>) => {
    setSelectedStatuses(next)
    if (next.length === 0) setExcluded(false)
  }

  const resetDisplay = () => {
    setHiddenProperties([])
    setOrdering("Default")
    setLayout("Table")
  }

  const choices = {
    label: "Status",
    options: STATUS_OPTIONS,
    value: selectedStatuses,
    onValueChange: changeStatuses,
    renderOption: renderStatus
  }

  const matching = TASKS.filter((task) =>
    selectedStatuses.length === 0 || selectedStatuses.includes(task.status) !== excluded
  )
  const rows = orderTasks(matching, layout, ordering)

  const [firstStatus] = selectedStatuses
  const summary = firstStatus !== undefined && selectedStatuses.length === 1 ?
    <Status kind={kindOf(firstStatus)}>{labelOf(firstStatus)}</Status> :
    (
      <FilterSummary
        values={selectedStatuses}
        plural="statuses"
        renderMark={(value) => <StatusMark kind={kindOf(value)} />}
      />
    )

  return (
    <div className="w-full max-w-xl text-[13px]">
      <div className="mb-3 flex items-center gap-1.5">
        <span className="mr-auto font-medium">
          Tasks <span className="ml-1 text-fg-muted">{rows.length}</span>
        </span>
        <AddFilterMenu>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger icon={<ViewIcon name="status" />}>Status</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className={filterSurface}>
              <FilterChoices {...choices} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </AddFilterMenu>
        <DisplayMenu
          changed={layout !== "Table" || hiddenProperties.length > 0 || ordering !== "Default"}
          onReset={resetDisplay}
        >
          <div className="space-y-5 px-4 pt-4 pb-3">
            <LayoutPicker value={layout} onValueChange={setLayout} />
            {layout === "Timeline" ?
              null :
              (
                <div className="flex items-center justify-between text-fg-muted">
                  Ordering
                  <ViewMenu label="Ordering" raised options={ORDERINGS} value={ordering} onValueChange={setOrdering} />
                </div>
              )}
          </div>
          <DisplayProperties>
            <p className="mb-3 text-fg-muted">Display properties</p>
            <PropertyPicker options={PROPERTIES} hidden={hiddenProperties} onValueChange={setHiddenProperties} />
          </DisplayProperties>
        </DisplayMenu>
      </div>

      {selectedStatuses.length > 0 ?
        (
          <div className="mb-2 flex rounded-lg bg-panel p-2">
            <FilterChip
              label="Status"
              excluded={excluded}
              onExclude={setExcluded}
              positive={selectedStatuses.length === 1 ? "is" : "is any of"}
              onRemove={() => changeStatuses([])}
              summary={summary}
            >
              <FilterChoices {...choices} selectedFirst />
            </FilterChip>
          </div>
        ) :
        null}

      <div className={layout === "Board" ? "grid gap-2 sm:grid-cols-2" : "divide-y divide-hairline"}>
        {rows.map((task) => (
          <div
            key={task.name}
            data-surface={layout === "Board" ? "card" : undefined}
            className={layout === "Board" ?
              "flex flex-wrap items-center gap-3 bg-panel p-3" :
              "flex flex-wrap items-center gap-3 px-2 py-2.5 hover:bg-hover"}
          >
            {layout === "Timeline" ?
              (
                <time
                  dateTime={`2026-12-${String(task.day).padStart(2, "0")}`}
                  className="w-16 border-r border-line text-xs tabular-nums text-fg-muted"
                >
                  Dec {task.day}
                </time>
              ) :
              null}
            <span className={layout === "Board" ? "basis-full font-medium" : "mr-auto"}>{task.name}</span>
            {hiddenProperties.includes("team") ? null : <span className="text-xs text-fg-muted">{task.team}</span>}
            {hiddenProperties.includes("status") ? null : <Status kind={task.status}>{STATUSES[task.status]}</Status>}
          </div>
        ))}
      </div>
      {rows.length === 0 ? <p className="py-6 text-center text-fg-muted">No matching tasks</p> : null}
    </div>
  )
}
