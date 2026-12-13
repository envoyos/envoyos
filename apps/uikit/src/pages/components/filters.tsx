import { DisplayMenu, DisplayProperties, LayoutPicker, PropertyPicker, type ViewLayout } from "@envoyos/ui/display-menu"
import { DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from "@envoyos/ui/dropdown-menu"
import {
  AddFilterMenu,
  FilterChip,
  FilterChoices,
  FilterMenu,
  FilterSummary,
  filterSurface,
  ViewMenu
} from "@envoyos/ui/filter-menu"
import { Status, type StatusKind, StatusMark } from "@envoyos/ui/status"
import { ViewIcon } from "@envoyos/ui/view-icon"
import { useState } from "react"
import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Filters and display",
  group: "Menus",
  order: 1,
  lead: "Filter a collection, edit a condition and change how the results appear."
}
const tasks: ReadonlyArray<{ name: string; status: StatusKind; owner: string; day: number }> = [
  { day: 10, name: "Review changes", status: "progress", owner: "Design" },
  { day: 12, name: "Prepare release", status: "planned", owner: "Engineering" },
  { day: 7, name: "Check contrast", status: "completed", owner: "Design" },
  { day: 14, name: "Archive old builds", status: "backlog", owner: "Engineering" },
  { day: 9, name: "Replace icons", status: "canceled", owner: "Design" }
]
const fields = [{ field: "status", label: "Status" }, { field: "owner", label: "Team" }]
function statusLabel(kind: StatusKind) {
  return kind === "progress" ? "In progress" : kind[0]!.toUpperCase() + kind.slice(1)
}
const labels = new Map(tasks.map(({ status }) => [statusLabel(status), status]))
function renderStatus(_label: string, value: string) {
  return <Status kind={labels.get(value)!}>{value}</Status>
}
function Collection() {
  const [selected, select] = useState<ReadonlyArray<string>>(["In progress", "Planned"])
  const [exclude, setExclude] = useState(false)
  const [hidden, hide] = useState<ReadonlyArray<string>>([])
  const [layout, setLayout] = useState<ViewLayout>("Table")
  const [order, sort] = useState("Default")
  const change = (next: ReadonlyArray<string>) => {
    select(next)
    if (!next.length) setExclude(false)
  }
  const choices = { label: "Status", options: [...labels.keys()], value: selected, change, renderValue: renderStatus }
  const rows = tasks.filter((row) => !selected.length || selected.some((v) => labels.get(v) === row.status) !== exclude)
  if (layout === "Timeline") rows.sort((a, b) => a.day - b.day)
  else if (order === "Name") rows.sort((a, b) => a.name.localeCompare(b.name))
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
          changed={layout !== "Table" || !!hidden.length || order !== "Default"}
          reset={() => {
            hide([])
            sort("Default")
            setLayout("Table")
          }}
        >
          <div className="space-y-5 px-4 pt-4 pb-3">
            <LayoutPicker value={layout} change={setLayout} />
            {layout !== "Timeline" && (
              <div className="flex items-center justify-between text-fg-muted">
                Ordering<ViewMenu label="Ordering" raised options={["Default", "Name"]} value={order} change={sort} />
              </div>
            )}
          </div>
          <DisplayProperties>
            <p className="mb-3 text-fg-muted">Display properties</p>
            <PropertyPicker options={fields} hidden={hidden} change={hide} />
          </DisplayProperties>
        </DisplayMenu>
      </div>
      {selected.length > 0 && (
        <div className="mb-2 flex rounded-lg bg-panel p-2">
          <FilterChip
            label="Status"
            excluded={exclude}
            onExclude={setExclude}
            positive={selected.length === 1 ? "is" : "is any of"}
            onRemove={() => change([])}
            summary={selected.length === 1
              ? renderStatus("", selected[0]!)
              : (
                <FilterSummary
                  values={selected}
                  plural="statuses"
                  renderMark={(v) => <StatusMark kind={labels.get(v)!} />}
                />
              )}
          >
            <FilterChoices {...choices} selectedFirst />
          </FilterChip>
        </div>
      )}
      <div className={layout === "Board" ? "grid gap-2 sm:grid-cols-2" : "divide-y divide-hairline"}>
        {rows.map((row) => (
          <div
            data-surface={layout === "Board" ? "card" : undefined}
            key={row.name}
            className={layout === "Board"
              ? "flex flex-wrap items-center gap-3 bg-panel p-3"
              : "flex flex-wrap items-center gap-3 px-2 py-2.5 hover:bg-hover"}
          >
            {layout === "Timeline" && (
              <time
                dateTime={`2026-12-${String(row.day).padStart(2, "0")}`}
                className="w-16 border-r border-line text-xs tabular-nums text-fg-muted"
              >
                Dec {row.day}
              </time>
            )}
            <span className={layout === "Board" ? "basis-full font-medium" : "mr-auto"}>{row.name}</span>
            {!hidden.includes("owner") && <span className="text-xs text-fg-muted">{row.owner}</span>}
            {!hidden.includes("status") && <Status kind={row.status}>{statusLabel(row.status)}</Status>}
          </div>
        ))}
      </div>
      {!rows.length && <p className="py-6 text-center text-fg-muted">No matching tasks</p>}
    </div>
  )
}
export default function FiltersPage() {
  const [value, change] = useState<ReadonlyArray<string>>([])
  return (
    <>
      <Section title="Collection controls">
        <Preview
          height="xl"
          code={"<FilterChip label=\"Status\" excluded={exclude} onExclude={setExclude} onRemove={clear} summary={summary}>\n  <FilterChoices {...choices} selectedFirst />\n</FilterChip>"}
        >
          <Collection />
        </Preview>
      </Section>
      <Section title="Search and select multiple values">
        <Preview code={"<FilterMenu label=\"Team\" all=\"All teams\" options={teams} value={value} change={change} />"}>
          <FilterMenu
            label="Team"
            all="All teams"
            options={["Design", "Engineering", "Support"]}
            value={value}
            change={change}
          />
        </Preview>
      </Section>
    </>
  )
}
