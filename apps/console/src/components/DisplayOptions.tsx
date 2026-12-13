import { DisplayMenu, DisplayProperties, LayoutPicker, PropertyPicker } from "@envoyos/ui/display-menu"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { ArrowDownUpIcon, ArrowUpIcon } from "@envoyos/ui/icons"
import { Switch } from "@envoyos/ui/switch"
import { Schema } from "effect"
import type { Column } from "../lib/collection.ts"

export const displaySettings = Schema.Struct({
  layout: Schema.Literals(["Default", "List", "Table", "Board", "Timeline"]),
  order: Schema.String,
  descending: Schema.Boolean,
  group: Schema.String,
  rowGroup: Schema.optionalKey(Schema.String),
  emptyColumns: Schema.optionalKey(Schema.Boolean),
  reverseColumns: Schema.optionalKey(Schema.Boolean),
  activityFields: Schema.optionalKey(Schema.Boolean),
  hidden: Schema.Array(Schema.String)
})
export type Settings = typeof displaySettings.Type
export const defaults: Settings = {
  layout: "Default",
  order: "",
  descending: false,
  group: "",
  hidden: ["id"]
}
export function DisplayOptions(
  { settings, columns, change }: { settings: Settings; columns: Array<Column>; change: (next: Settings) => void }
) {
  const { layout, order, descending, group, hidden } = settings
  const groups = columns.filter((c) => c.groupable)
  const dates = columns.filter((c) => c.date)
  const ordering = [{ field: "name", label: "Name" }, ...columns]
  const options = layout === "Timeline" ? dates : groups
  return (
    <DisplayMenu changed={layout !== "Default" || !!order} reset={() => change(defaults)}>
      <div className="space-y-5 px-4 pt-4 pb-3">
        <LayoutPicker
          value={layout === "Default" || layout === "Table" ? "List" : layout}
          board={!!groups.length}
          timeline={!!dates.length}
          change={(name) =>
            change({
              ...settings,
              layout: name,
              rowGroup: "",
              group: name === "Timeline" ? dates[0]!.field : name === "Board" ? groups[0]!.field : ""
            })}
        />
        <div className="grid grid-cols-[1fr_auto] items-center gap-2 text-fg-muted font-medium">
          {options.length > 0 && (
            <>
              {layout === "Board" ? "Columns" : layout === "Timeline" ? "Date field" : "Grouping"}
              <div className="flex items-center justify-end gap-1">
                {layout === "Board" && (
                  <button
                    type="button"
                    aria-label="Reverse columns"
                    aria-pressed={!!settings.reverseColumns}
                    className="grid size-6 place-items-center rounded-md hover:bg-hover text-fg"
                    onClick={() => change({ ...settings, reverseColumns: !settings.reverseColumns })}
                  >
                    <ArrowDownUpIcon size={14} />
                  </button>
                )}
                <ViewMenu
                  raised
                  label={layout === "Timeline" ? "Date field" : "Grouping"}
                  value={options.find((c) => c.field === group)?.label ?? "No grouping"}
                  options={[
                    ...(["Board", "Timeline"].includes(layout) ? [] : ["No grouping"]),
                    ...options.map((c) => c.label)
                  ]}
                  change={(value) =>
                    change({
                      ...settings,
                      layout: layout === "Default" ? "List" : layout,
                      rowGroup: "",
                      group: options.find((c) => c.label === value)?.field ?? ""
                    })}
                />
              </div>
            </>
          )}
          {layout === "Board" && groups.length > 1 && (
            <>
              Rows<ViewMenu
                raised
                label="Rows"
                value={groups.find((c) => c.field === settings.rowGroup)?.label ?? "No grouping"}
                options={[
                  "No grouping",
                  ...groups.filter((c) => c.field !== group && (layout !== "Board" || c.field !== settings.rowGroup))
                    .map((c) => c.label)
                ]}
                change={(value) =>
                  change({ ...settings, rowGroup: groups.find((c) => c.label === value)?.field ?? "" })}
              />
            </>
          )}
          Ordering
          <div className="flex items-center justify-end gap-1">
            {order && (
              <button
                type="button"
                aria-label={descending ? "Sort ascending" : "Sort descending"}
                className="grid size-6 place-items-center rounded-md hover:bg-hover"
                onClick={() => change({ ...settings, descending: !descending })}
              >
                <ArrowUpIcon className={descending ? "rotate-180" : ""} size={14} />
              </button>
            )}
            <ViewMenu
              raised
              label="Ordering"
              value={ordering.find((c) => c.field === order)?.label ?? "Default"}
              options={["Default", ...ordering.map((c) => c.label)]}
              change={(value) =>
                change({
                  ...settings,
                  order: ordering.find((c) => c.label === value)?.field ?? "",
                  descending: dates.some((c) => c.label === value) || value === "Duration"
                })}
            />
          </div>
        </div>
      </div>
      <DisplayProperties>
        <div className="mb-2 font-medium">{layout === "Default" ? "List" : layout} options</div>
        {layout === "Board" && (
          <label className="flex justify-between items-center mb-4 text-fg-muted font-medium">
            Show empty columns<Switch
              size="sm"
              checked={settings.emptyColumns !== false}
              onCheckedChange={(checked) => change({ ...settings, emptyColumns: checked })}
            />
          </label>
        )}
        {layout !== "Board" && layout !== "Timeline" && (
          <label className="flex justify-between items-center mb-4 text-fg-muted font-medium">
            Table<Switch
              size="sm"
              checked={layout === "Table"}
              onCheckedChange={(checked) => change({ ...settings, layout: checked ? "Table" : "List" })}
            />
          </label>
        )}
        <p className="mb-3 text-fg-muted font-medium">Display properties</p>
        <PropertyPicker
          options={columns.filter((c) => c.field !== group && (layout !== "Board" || c.field !== settings.rowGroup))}
          hidden={hidden}
          change={(hidden) => change({ ...settings, layout: layout === "Default" ? "List" : layout, hidden })}
        />
      </DisplayProperties>
    </DisplayMenu>
  )
}
