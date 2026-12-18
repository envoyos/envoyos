/**
 * Browse the catalog or review the exact permissions selected across all apps.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { ChevronRightIcon, EyeIcon, PencilIcon, PlugIcon } from "@envoyos/ui/icons"
import { SearchField } from "@envoyos/ui/input"
import { useRef, useState } from "react"

import type { AppPermission, ConnectedPermission } from "../model/mcpPermissions.ts"

function PermissionRow({ item, checked, toggle }: {
  item: AppPermission
  checked: boolean
  toggle: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const access = item.kind !== "Tool" ? item.kind : item.write ? "Write" : "Read"

  return (
    <div className="flex scroll-mt-32 items-center gap-1 pr-2 hover:bg-hover has-checked:bg-accent-solid/5">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-3">
        <Checkbox checked={checked} onCheckedChange={toggle} aria-label={item.title + " (" + access + ")"} />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex items-center justify-between gap-2">
            <span className="font-medium wrap-anywhere">{item.title}</span>
            <span
              className={"flex shrink-0 items-center gap-1.5 text-xs " +
                (item.write ? "text-warning-fg" : "text-fg-muted")}
            >
              {item.write ? <PencilIcon size={13} /> : <EyeIcon size={13} />}
              {access}
            </span>
          </span>
          <span className={"text-xs text-fg-muted " + (expanded ? "wrap-anywhere" : "truncate")}>
            {item.description}
          </span>
          {expanded && <code className="mt-1 text-xs wrap-anywhere">{item.name}</code>}
        </span>
      </label>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="text-icon"
        aria-expanded={expanded}
        aria-label={"Details for " + item.title}
        onClick={() => setExpanded(!expanded)}
      >
        <ChevronRightIcon className={expanded ? "rotate-90" : ""} />
      </Button>
    </div>
  )
}

/** @internal */
export function McpPermissions({ items, connected, selected, change }: {
  items: ReadonlyArray<AppPermission>
  connected: ReadonlyArray<ConnectedPermission>
  selected: ReadonlySet<string>
  change: (keys: Array<string>) => void
}) {
  const [tab, setTab] = useState("App access")
  const [search, setSearch] = useState("")
  const list = useRef<HTMLDivElement>(null)

  const tabs = [
    { label: "App access", count: items.length },
    { label: "Connected", count: connected.length },
    { label: "Selected", count: selected.size }
  ].filter(({ label, count }) => count || label === "Selected")
  const current = tabs.some(({ label }) => label === tab) ? tab : tabs[0].label
  const query = search.trim().toLowerCase()
  const matches = (key: string, text: string) =>
    (current !== "Selected" || selected.has(key)) && text.toLowerCase().includes(query)

  const groups = new Map<string, Array<AppPermission>>()

  for (const item of current === "Connected" ? [] : items) {
    const access = item.write ? "write" : "read"
    const text = query === "read" || query === "write"
      ? access
      : [item.title, item.name, item.description, item.kind].join(" ")
    if (!matches(item.key, text)) continue

    const group = groups.get(item.app)
    if (group) group.push(item)
    else groups.set(item.app, [item])
  }

  const operations = connected.filter(({ key, title, grant }) =>
    current !== "App access" && matches(key, [title, grant.operation, grant.target, grant.app].join(" "))
  )

  function filter(value: string) {
    setSearch(value)
    list.current?.scrollIntoView({ block: "nearest" })
  }

  function toggle(key: string) {
    const next = new Set(selected)
    if (!next.delete(key)) next.add(key)
    change([...next])
  }

  return (
    <div className="@container relative grid min-w-0 gap-3">
      <div ref={list} className="absolute top-0 scroll-mt-16" />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3 bg-bg @min-[600px]:sticky @min-[600px]:top-12 @min-[600px]:z-1 @min-[600px]:-mt-4 @min-[600px]:pt-4 @min-[600px]:pb-3 @min-[600px]:-mb-3">
        <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label="Permissions">
          {tabs.map(({ label, count }) => (
            <Button
              key={label}
              type="button"
              size="sm"
              variant={label === current ? "secondary" : "ghost"}
              className="gap-1 px-1.5 @min-[330px]:gap-1.5 @min-[330px]:px-2"
              aria-pressed={label === current}
              onClick={() => {
                setTab(label)
                filter("")
              }}
            >
              {label}
              <span className="hidden text-fg-muted tabular-nums @min-[310px]:inline">{count}</span>
            </Button>
          ))}
        </div>
        <SearchField
          className="w-full @min-[550px]:ml-auto @min-[550px]:w-56"
          value={search}
          onValueChange={filter}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault()
          }}
          aria-label="Search permissions"
          placeholder="Search permissions"
        />
      </div>
      {[...groups].map(([app, choices]) => {
        const count = choices.filter(({ key }) => selected.has(key)).length
        const readOnly = choices.every(({ key, write }) => selected.has(key) === !write)
        const preset = !count ? "None" : count === choices.length ? "All" : readOnly ? "Read only" : undefined

        function choose(label: string) {
          const next = new Set(selected)

          for (const { key, write } of choices) {
            if (label === "All" || (label === "Read only" && !write)) next.add(key)
            else next.delete(key)
          }

          change([...next])
        }

        return (
          <section key={app} className="min-w-0 overflow-hidden rounded-xl border border-hairline">
            <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 bg-panel px-3 py-2">
              <h3 className="flex items-center gap-2 font-medium">
                <AppLabel app={app} />
                <span className="text-xs font-normal text-fg-muted tabular-nums">
                  {query ? choices.length + " found" : current === "Selected" ? count : count + " of " + choices.length}
                </span>
              </h3>
              {!query && current === "App access" && (
                <div className="flex items-center gap-0.5 rounded-lg bg-field p-0.5">
                  {["None", "Read only", "All"].map((label) => (
                    <Button
                      key={label}
                      type="button"
                      size="xs"
                      variant="ghost"
                      aria-pressed={label === preset}
                      className="rounded-md text-fg-muted aria-pressed:bg-selected aria-pressed:text-ink"
                      onClick={() => choose(label)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              )}
            </header>
            <div className="divide-y divide-hairline border-t border-hairline">
              {choices.map((item) => (
                <PermissionRow
                  key={item.key}
                  item={item}
                  checked={selected.has(item.key)}
                  toggle={() => toggle(item.key)}
                />
              ))}
            </div>
          </section>
        )
      })}
      {operations.length > 0 && (
        <section className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline">
          <h3 className="flex h-11 items-center gap-2 bg-panel px-3 font-medium">
            <PlugIcon size={16} className="text-icon" />Connected tools
          </h3>
          {operations.map(({ key, title, grant }) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-hover has-checked:bg-accent-solid/5"
            >
              <Checkbox checked={selected.has(key)} onCheckedChange={() => toggle(key)} />
              <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span title={grant.operation} className="font-medium">{title}</span>
                  <span className="text-xs text-fg-muted">
                    <AppLabel app={grant.app} />
                  </span>
                </span>
                <span className="text-xs text-fg-muted">
                  Target <code>{grant.target}</code>
                </span>
              </span>
            </label>
          ))}
        </section>
      )}
      {!groups.size && !operations.length && (
        <p role="status" className="rounded-xl border border-hairline p-8 text-center text-fg-muted">
          {query ? "No matching permissions." : "No permissions selected."}
        </p>
      )}
    </div>
  )
}
