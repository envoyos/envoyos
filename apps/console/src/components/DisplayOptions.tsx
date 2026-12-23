/**
 * The display menu of a list: layout, grouping, ordering and visible properties.
 * @stability unstable
 * @since 0.0.1
 */
import { DisplayMenu, DisplayProperties, LayoutPicker, PropertyPicker } from "@envoyos/ui/display-menu"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { ArrowDownUpIcon, ArrowUpIcon } from "@envoyos/ui/icons"
import { Switch } from "@envoyos/ui/switch"
import { Equal, Schema } from "effect"

import type { Facts } from "../lib/collection.ts"

/**
 * How a list is displayed, as saved in the account's preferences.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const displaySettings = Schema.Struct({
  layout: Schema.Literals(["table", "board", "timeline"]),
  order: Schema.String,
  descending: Schema.Boolean,
  group: Schema.String,
  rowGroup: Schema.optionalKey(Schema.String),
  emptyColumns: Schema.optionalKey(Schema.Boolean),
  reverseColumns: Schema.optionalKey(Schema.Boolean),
  hidden: Schema.Array(Schema.String)
})

/**
 * The decoded display settings of a list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Settings = typeof displaySettings.Type

/**
 * A table ordered by name, ungrouped, with the ID and trace columns hidden.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const tableDefaults: Settings = {
  layout: "table",
  order: "",
  descending: false,
  group: "",
  hidden: ["id", "trace"]
}

// Menus key options by column ID, because two columns may share a label. This option stands for no column.
const none = "~none"

/**
 * The layout, grouping, ordering and visible properties of a list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DisplayOptions(
  { settings, columns, change, defaults }: {
    defaults: Settings
    settings: Settings
    columns: ReadonlyArray<Facts>
    change: (next: Settings) => void
  }
) {
  const { layout, order, descending, group, hidden } = settings
  const groups = columns.filter((column) => column.groupable)
  const dates = columns.filter((column) => column.date)
  const ordering = [{ id: "name", label: "Name" }, ...columns]
  const options = layout === "timeline" ? dates : groups
  const choicesOf = (fields: ReadonlyArray<{ id: string; label: string }>, empty?: string) => [
    ...(empty === undefined ? [] : [{ value: none, label: empty }]),
    ...fields.map(({ id, label }) => ({ value: id, label }))
  ]

  return (
    <DisplayMenu
      changed={layout !== defaults.layout || !!order || group !== defaults.group ||
        !Equal.equals(hidden, defaults.hidden)}
      onReset={() => change(defaults)}
    >
      <div className="space-y-5 px-4 pt-4 pb-3">
        <LayoutPicker
          value={layout}
          board={!!groups.length}
          timeline={!!dates.length}
          onValueChange={(name) =>
            change({
              ...settings,
              layout: name,
              rowGroup: "",
              group: name === "timeline" ? dates[0].id : name === "board" ? groups[0].id : ""
            })}
        />
        <div className="grid grid-cols-[1fr_auto] items-center gap-2 text-fg-muted font-medium">
          {options.length > 0 && (
            <>
              {layout === "board" ? "Columns" : layout === "timeline" ? "Date field" : "Grouping"}
              <div className="flex items-center justify-end gap-1">
                {layout === "board" && (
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
                  label={layout === "timeline" ? "Date field" : "Grouping"}
                  value={group || none}
                  options={choicesOf(options, layout === "table" ? "No grouping" : undefined)}
                  onValueChange={(value) => change({ ...settings, rowGroup: "", group: value === none ? "" : value })}
                />
              </div>
            </>
          )}
          {layout === "board" && groups.length > 1 && (
            <>
              Rows<ViewMenu
                raised
                label="Rows"
                value={settings.rowGroup || none}
                options={choicesOf(
                  groups.filter((column) =>
                    column.id !== group && (layout !== "board" || column.id !== settings.rowGroup)
                  ),
                  "No grouping"
                )}
                onValueChange={(value) => change({ ...settings, rowGroup: value === none ? "" : value })}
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
              value={order || none}
              options={choicesOf(ordering, "Default")}
              onValueChange={(value) =>
                change({
                  ...settings,
                  order: value === none ? "" : value,
                  descending: dates.some((column) => column.id === value) || value === "durationMs"
                })}
            />
          </div>
        </div>
      </div>
      <DisplayProperties>
        <div className="mb-2 font-medium">{layout} options</div>
        {layout === "board" && (
          <label className="flex justify-between items-center mb-4 text-fg-muted font-medium">
            Show empty columns<Switch
              size="sm"
              checked={settings.emptyColumns !== false}
              onCheckedChange={(checked) => change({ ...settings, emptyColumns: checked })}
            />
          </label>
        )}
        <p className="mb-3 text-fg-muted font-medium">Display properties</p>
        <PropertyPicker
          options={columns.filter((column) =>
            column.id !== group && (layout !== "board" || column.id !== settings.rowGroup)
          ).map((
            { id, label }
          ) => ({ value: id, label }))}
          hidden={hidden}
          onValueChange={(hidden) => change({ ...settings, hidden })}
        />
      </DisplayProperties>
    </DisplayMenu>
  )
}
