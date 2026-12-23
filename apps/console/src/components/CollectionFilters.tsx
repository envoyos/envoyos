/**
 * The filter menu and the bar of active filters above a list.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@envoyos/ui/date-picker"
import {
  DropdownMenuItem,
  DropdownMenuSearch,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from "@envoyos/ui/dropdown-menu"
import {
  AddFilterMenu,
  FilterChip,
  FilterChoices,
  FilterSummary,
  filterSurface as surface,
  toggleFilter,
  useFilterPresentation
} from "@envoyos/ui/filter-menu"
import { AlignLeftIcon, CheckIcon, HashIcon, LayersIcon, LayoutGridIcon, PlugIcon, Workflow } from "@envoyos/ui/icons"
import { StatusMark } from "@envoyos/ui/status"
import { ViewIcon } from "@envoyos/ui/view-icon"
import { useHotkey } from "@tanstack/react-hotkeys"
import { Equal } from "effect"
import { useState } from "react"

import { type Conditions, empty, type Facts, periods, type Rule } from "../lib/collection.ts"
import { statusKind } from "./Status.tsx"
import { FilterValue, renderFilterOption, useFilterOptions } from "./ViewMenu.tsx"

function FieldIcon({ column }: { column: Facts }) {
  if (column.date) return <ViewIcon name="date" />
  if (column.id === "status") return <ViewIcon name="status" />

  const Icon = column.id === "text"
    ? AlignLeftIcon
    : column.id === "app"
    ? LayoutGridIcon
    : column.id === "provider" || column.id === "accountProvider"
    ? PlugIcon
    : column.id === "id"
    ? HashIcon
    : column.id === "job"
    ? Workflow
    : null
  return Icon ? <Icon size={16} /> : <ViewIcon name="tag" />
}

interface Props {
  openAi: () => void
  columns: ReadonlyArray<Facts>
  conditions: Conditions
  change: (next: Conditions) => void
  saved: Conditions
  save: (next: Conditions) => void
}
function update({ conditions, change }: Props, field: string, values: ReadonlyArray<string>) {
  const rules = conditions.rules.filter((rule) => rule.field !== field)
  const current = conditions.rules.find((rule) => rule.field === field)
  change({
    ...conditions,
    rules: !values.length
      ? rules
      : current
      ? conditions.rules.map((rule) => rule === current ? { ...rule, values } : rule)
      : [...rules, { field, values, exclude: false }]
  })
}

function Values({ column, props, edit = false }: { column: Facts; props: Props; edit?: boolean }) {
  const value = props.conditions.rules.find((rule) => rule.field === column.id)?.values ?? []
  const range = column.date ? value.find((item) => item.includes("/"))?.split("/") : undefined
  const [from, setFrom] = useState(range?.[0] ?? "")
  const [to, setTo] = useState(range?.[1] ?? "")
  const presentation = useFilterPresentation()
  const [phrase, setPhrase] = useState(value[0] ?? "")
  const options = useFilterOptions(column)

  if (column.id === "text") {
    return (
      <>
        <DropdownMenuSearch placeholder="Contains text…" value={phrase} onChange={setPhrase} />
        <DropdownMenuItem disabled={!phrase.trim()} onSelect={() => update(props, column.id, [phrase.trim()])}>
          Apply filter
        </DropdownMenuItem>
      </>
    )
  }

  return (
    <>
      <FilterChoices
        renderOption={renderFilterOption(column)}
        selectedFirst={edit}
        label={column.label}
        options={options(column.date ? periods : column.options)}
        value={value}
        onValueChange={(values) => update(props, column.id, values)}
      />
      {column.date && (
        <>
          <DropdownMenuSeparator />
          <div className="grid gap-2 p-2 text-xs text-fg-muted">
            Custom timeframe
            {(["From", "To"] as const).map((label) => (
              <DatePicker
                key={label}
                value={(label === "From" ? from : to) || null}
                onValueChange={(next) => (label === "From" ? setFrom : setTo)(typeof next === "string" ? next : "")}
              >
                <DatePickerInput aria-label={label} placeholder={label} />
                <DatePickerTrigger aria-label={"Choose " + label.toLowerCase() + " date"} />
                <DatePickerContent side={presentation === "sheet" ? "top" : "left"} align="end" sideOffset={14} />
              </DatePicker>
            ))}
            <button
              type="button"
              disabled={!from && !to || !!to && from > to}
              className="surface-control rounded-md p-1.5 text-fg disabled:opacity-40"
              onClick={() => update(props, column.id, [from + "/" + to])}
            >
              Apply dates
            </button>
          </div>
        </>
      )}
    </>
  )
}

function Picker({ props }: { props: Props }) {
  const [term, setTerm] = useState("")
  const visible = props.columns.filter((item) =>
    item.label.toLowerCase().includes(term.toLowerCase()) || (item.date && "dates".includes(term.toLowerCase()))
  )
  const suggestions = term.trim() ?
    props.columns.flatMap((column) =>
      (column.date ? periods : column.options).filter((item) => item.toLowerCase().includes(term.trim().toLowerCase()))
        .map((item) => ({ column, item }))
    ).slice(0, 12) :
    []
  const dates = visible.filter((item) => item.date)
  function field(column: Facts) {
    return (
      <DropdownMenuSub key={column.id}>
        <DropdownMenuSubTrigger icon={<FieldIcon column={column} />}>{column.label}</DropdownMenuSubTrigger>
        <DropdownMenuSubContent
          side={column.date ? "left" : "right"}
          className={column.date ? "w-60" : surface + " w-[175px]"}
        >
          <Values props={props} column={column} />
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    )
  }

  return (
    <>
      <DropdownMenuSearch placeholder="Add filter…" shortcut="F" value={term} onChange={setTerm} />
      {!term && (
        <>
          <DropdownMenuItem icon={<ViewIcon name="ai" />} onSelect={props.openAi}>AI filter</DropdownMenuItem>
          <DropdownMenuSeparator />
          {props.saved.rules.length > 0 && (
            <>
              <DropdownMenuItem icon={<LayersIcon />} onSelect={() => props.change(props.saved)}>
                Saved filters
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => props.save(empty)}>Delete saved filters</DropdownMenuItem>
            </>
          )}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger icon={<ViewIcon name="advanced" />}>Advanced filter</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {[false, true].map((any) => (
                <DropdownMenuItem
                  className="ps-2!"
                  key={String(any)}
                  onSelect={() => props.change({ ...props.conditions, any })}
                >
                  {any ? "Match any filter" : "Match all filters"}
                  {props.conditions.any === any && <CheckIcon className="ml-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
        </>
      )}
      {visible.filter((item) => !item.date && item.id !== "id" && item.id !== "text").map(field)}
      {!!dates.length && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger icon={<ViewIcon name="date" />}>Dates</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>{dates.map(field)}</DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      {!term && <DropdownMenuSeparator />}
      {visible.filter((item) => item.id === "id" || item.id === "text").map(field)}
      {!!visible.length && !!suggestions.length && <DropdownMenuSeparator />}
      {suggestions.map(({ column, item }) => {
        const values = props.conditions.rules.find((rule) => rule.field === column.id)?.values ?? []
        return (
          <DropdownMenuItem
            key={column.id + ":" + item}
            onSelect={() => update(props, column.id, toggleFilter(values, item))}
          >
            <FilterValue field={column} value={item} />
            <span className="ml-auto text-xs text-fg-muted">{column.label}</span>
            {values.includes(item) && <CheckIcon />}
          </DropdownMenuItem>
        )
      })}
      {!suggestions.length && !visible.length && <p className="p-3 text-xs text-fg-muted">No matching filters</p>}
    </>
  )
}

/**
 * The Filter button and its menu of columns and values. F opens it when the list has columns to filter.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FilterButton(props: Props) {
  const [open, setOpen] = useState(false)
  useHotkey("F", () => setOpen(true), { enabled: !!props.columns.length })
  useHotkey("Alt+Shift+F", () => props.change(empty))

  return (
    <AddFilterMenu open={open} onOpenChange={setOpen} title="Add filter (F)">
      <Picker props={props} />
    </AddFilterMenu>
  )
}

function Summary({ column, rule }: { column: Facts; rule: Rule }) {
  const values = rule.values
  if (values.length === 1) {
    const value = values[0]
    if (column.date && value.includes("/")) {
      return <span>{value.split("/").map((part) => part || "Any date").join(" to ")}</span>
    }

    return <FilterValue field={column} value={value} />
  }
  const plural = column.id === "status"
    ? "statuses"
    : column.id === "category"
    ? "categories"
    : column.id === "urgency"
    ? "priorities"
    : column.date
    ? "periods"
    : column.id === "id"
    ? "IDs"
    : column.label.toLowerCase() + "s"
  if (column.id === "app") {
    return <FilterSummary values={values} plural={plural} renderMark={(app) => <AppMark app={app} />} />
  }
  if (column.id === "status" && !values.some((item) => /^(unread|read)$/i.test(item))) {
    return (
      <FilterSummary values={values} plural={plural} renderMark={(value) => <StatusMark kind={statusKind(value)} />} />
    )
  }

  return (
    <>
      <FieldIcon column={column} /> {values.length} {plural}
    </>
  )
}

/**
 * The active filters as chips, with the any or all switch and saving the view. Renders nothing without filters.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FilterBar(props: Props) {
  const { conditions, change, save, saved } = props
  if (!conditions.rules.length && !conditions.any) return null

  // Decoding the saved view reorders each rule's keys, so the comparison is structural.
  const same = Equal.equals(conditions, saved)

  return (
    <div className="panel-surface mx-3 mb-3 flex flex-wrap items-center gap-2 rounded-lg border-[0.5px] border-hairline bg-panel p-2.5 text-xs tracking-normal @min-[720px]:mx-[22px]">
      <div className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-x-1.5 gap-y-1">
        {(conditions.rules.length > 1 || conditions.any) && (
          <button
            type="button"
            className="rounded-md px-1.5 py-1 text-fg-muted hover:bg-hover"
            onClick={() => change({ ...conditions, any: !conditions.any })}
          >
            {conditions.any ? "Match any" : "Match all"}
          </button>
        )}
        {conditions.rules.map((rule) => {
          const column = props.columns.find((item) => item.id === rule.field)
          if (!column) return null

          const positive = rule.field === "text" ? "contains" : rule.values.length > 1 ? "is any of" : "is"
          const negative = rule.field === "text" ? "excludes" : "is not"

          return (
            <FilterChip
              key={rule.field}
              label={column.label}
              positive={positive}
              negative={negative}
              excluded={!!rule.exclude}
              onExclude={(exclude) =>
                change({
                  ...conditions,
                  rules: conditions.rules.map((item) => item === rule ? { ...item, exclude } : item)
                })}
              onRemove={() => update(props, column.id, [])}
              summary={<Summary rule={rule} column={column} />}
              className={column.date ? "w-60" : ""}
            >
              <Values props={props} column={column} edit />
            </FilterChip>
          )
        })}
        <AddFilterMenu secondary>
          <Picker props={props} />
        </AddFilterMenu>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          className="px-1 hover:text-ink"
          title="Clear filters (Alt Shift F)"
          onClick={() => change(empty)}
        >
          Clear
        </button>
        {!!conditions.rules.length && (
          <button
            type="button"
            disabled={same}
            className="surface-control h-6 rounded-full px-2 font-medium disabled:text-fg-muted"
            onClick={() => save(conditions)}
          >
            {same ? "Saved" : "Save"}
          </button>
        )}
      </div>
    </div>
  )
}
