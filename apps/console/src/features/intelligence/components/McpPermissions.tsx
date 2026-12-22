/**
 * Browse the catalog or review the exact permissions selected across all apps.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, AppLabel, appName } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import {
  BookOpenIcon,
  CheckCheckIcon,
  ChevronRightIcon,
  EyeIcon,
  FileTextIcon,
  MessageSquareIcon,
  PencilIcon,
  PlugIcon
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { SearchField } from "@envoyos/ui/search-field"
import { Option, Schema } from "effect"
import { use, useState } from "react"

import type { AppPermission, ConnectedPermission } from "../model/mcpPermissions.ts"

const icons = {
  Setup: PlugIcon,
  Skill: BookOpenIcon,
  Prompt: MessageSquareIcon,
  Resource: FileTextIcon,
  Write: PencilIcon,
  Read: EyeIcon
}

function PermissionRow({ item, checked, toggle }: {
  item: AppPermission
  checked: boolean
  toggle: () => void
}) {
  const [expanded, setExpanded] = useState(false)

  const access = item.kind !== "Tool" ? item.kind : item.write ? "Write" : "Read"
  const Icon = icons[access]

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
              <Icon size={13} />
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

type Choice = AppPermission | ConnectedPermission

function category(item: Choice) {
  if ("grant" in item) return "Connected"
  return item.kind === "Tool"
    ? item.write ? "Write tools" : "Read tools"
    : item.kind === "Setup"
    ? "Account setup"
    : item.kind + "s"
}

function matches(item: Choice, query: string) {
  if ("grant" in item) {
    const { operation, target } = item.grant

    return [item.title, operation, target].join(" ").toLowerCase().includes(query)
  }

  if (query === "write" || query === "read") return query === (item.write ? "write" : "read")
  return [item.name, item.title, item.description, category(item)].join(" ").toLowerCase().includes(query)
}

function PermissionGroup({ app, name, choices, selected, change, searching, reviewing, reveal }: {
  app: string | undefined
  name: string
  choices: ReadonlyArray<Choice>
  selected: ReadonlySet<string>
  change: (keys: Array<string>) => void
  searching: boolean
  reviewing: boolean
  reveal: boolean
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState("")

  const sections = ["Read tools", "Write tools", "Skills", "Resources", "Prompts", "Account setup", "Connected"].filter(
    (section) => choices.some((item) => category(item) === section)
  )
  const current = sections.includes(tab) ? tab : sections[0]
  const rows = searching ? choices : choices.filter((item) => category(item) === current)
  const expanded = reveal || open
  const sectionSelected = rows.every(({ key }) => selected.has(key))
  const count = choices.filter(({ key }) => selected.has(key)).length
  const writes = choices.filter((item) => "write" in item && item.write).length
  const readOnly = choices.every((item) => "write" in item && selected.has(item.key) === !item.write)
  const preset = !count ? "None" : count === choices.length ? "All" : readOnly ? "Read only" : "Custom"
  const presets = writes && writes < choices.length ? ["None", "Read only", "All"] as const : ["None", "All"] as const

  function choose(items: ReadonlyArray<Choice>, mode: "None" | "Read only" | "All") {
    const next = new Set(selected)

    for (const item of items) {
      if (mode === "All" || (mode === "Read only" && "write" in item && !item.write)) next.add(item.key)
      else next.delete(item.key)
    }

    change([...next])
  }

  return (
    <section className="min-w-0" aria-label={name}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 @min-[600px]:px-4">
        <button
          type="button"
          className="focus-ring flex min-w-0 flex-1 basis-64 items-center gap-2.5 rounded-md text-left enabled:hover:text-ink"
          aria-expanded={expanded}
          disabled={reveal}
          onClick={() => setOpen(!open)}
        >
          <ChevronRightIcon size={14} className={"shrink-0 text-icon " + (expanded ? "rotate-90" : "")} />
          <span className="grid min-w-0 flex-1 gap-1 @min-[840px]:grid-cols-[minmax(12rem,22cqw)_minmax(0,1fr)] @min-[840px]:items-center">
            <span className="flex min-w-0 items-center gap-2 font-medium">
              {app ? <AppLabel app={app} /> : (
                <>
                  <PlugIcon size={16} className="text-icon" />Connected tools
                </>
              )}
              <span className="shrink-0 text-xs font-normal text-fg-muted tabular-nums">
                {searching
                  ? choices.length + " found"
                  : reviewing
                  ? count + " selected"
                  : count + " of " + choices.length}
              </span>
            </span>
            <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
              {sections.map((section) => {
                const size = choices.filter((item) => category(item) === section).length
                if (section === "Connected") {
                  return (
                    <span key={section} className={count ? "text-pretty" : "truncate"}>
                      {count > 0
                        ? "Includes reports and a summary prompt for selected tools"
                        : choices.slice(0, 2).map((item) => item.title).join(", ") +
                          (size > 2 ? " and " + (size - 2) + " more" : "")}
                    </span>
                  )
                }
                const label = section.toLowerCase()

                return <span key={section}>{size} {size === 1 ? label.slice(0, -1) : label}</span>
              })}
            </span>
          </span>
        </button>
        {!searching && !reviewing && (
          <div
            role="group"
            aria-label={name + " access"}
            className="ml-auto flex items-center gap-0.5 rounded-lg bg-field p-0.5"
          >
            {presets.map((label) => (
              <Button
                key={label}
                type="button"
                size="xs"
                variant="ghost"
                className="rounded-md px-3 text-fg-muted aria-pressed:bg-selected aria-pressed:text-ink"
                aria-pressed={preset === label}
                onClick={() => choose(choices, label)}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
      </div>
      {expanded && (
        <div className="border-t border-hairline bg-panel">
          {!searching && sections.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 border-b border-hairline p-2">
              {sections.map((section) => (
                <Button
                  key={section}
                  type="button"
                  size="xs"
                  variant={current === section ? "secondary" : "ghost"}
                  aria-pressed={current === section}
                  onClick={() => setTab(section)}
                >
                  {section}
                </Button>
              ))}
              {!reviewing && (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  className="ml-auto text-fg-muted"
                  onClick={() => choose(rows, sectionSelected ? "None" : "All")}
                >
                  {sectionSelected ? "Clear" : "Select"} {current.toLowerCase()}
                </Button>
              )}
            </div>
          )}
          <div
            key={searching ? "results" : current}
            className="max-h-[min(48dvh,26rem)] divide-y divide-hairline overflow-y-auto"
          >
            {rows.map((item) => {
              const checked = selected.has(item.key)
              const toggle = () => choose([item], checked ? "None" : "All")
              if (!("grant" in item)) {
                return <PermissionRow key={item.key} item={item} checked={checked} toggle={toggle} />
              }

              return (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-hover has-checked:bg-accent-solid/5"
                >
                  <Checkbox checked={checked} onCheckedChange={toggle} />
                  <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
                    <span title={item.grant.operation} className="font-medium">{item.title}</span>
                    <span className="text-xs text-fg-muted">
                      Target <code>{item.grant.target}</code>
                    </span>
                  </span>
                  <AppLabel app={item.grant.app} />
                </label>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

/**
 * Lists app and account permissions for an MCP client, and reports the selected keys through `change`.
 * @internal
 */
export function McpPermissions({ items, connected, selected, change }: {
  items: ReadonlyArray<AppPermission>
  connected: ReadonlyArray<ConnectedPermission>
  selected: ReadonlySet<string>
  change: (keys: Array<string>) => void
}) {
  const [reviewing, setReviewing] = useState(false)
  const [search, setSearch] = useState("")

  const query = search.trim().toLowerCase()
  const identities = use(AppIdentities)
  const label = (app: string) => identities.get(app)?.name ?? appName(app)
  const groups = new Map<string | undefined, Array<Choice>>()

  for (const item of [...items, ...connected]) {
    if (reviewing && !selected.has(item.key)) continue

    const app = "grant" in item ? undefined : item.app
    const group = groups.get(app)
    if (group) group.push(item)
    else groups.set(app, [item])
  }

  const results = [...groups].flatMap(([app, entries]) => {
    const name = app ? label(app) : "Connected tools"
    const searching = query !== "" && !name.toLowerCase().includes(query)
    const choices = searching ?
      entries.filter((item) =>
        matches(item, query) || ("grant" in item && label(item.grant.app).toLowerCase().includes(query))
      ) :
      entries

    return choices.length ? [{ app, name, choices, searching }] : []
  })
  const all = selected.size === items.length + connected.length

  return (
    <div className="@container grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2 bg-bg @min-[680px]:sticky @min-[680px]:top-0 @min-[680px]:z-1 @min-[680px]:-my-3 @min-[680px]:py-3">
        <h3 className="mr-auto text-sm font-semibold">Permissions</h3>
        <SearchField
          className="order-last w-full @min-[600px]:order-none @min-[600px]:w-56"
          value={search}
          onValueChange={setSearch}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault()
          }}
          aria-label="Search permissions"
          placeholder="Search permissions"
        />
        <Button
          type="button"
          size="sm"
          variant={reviewing ? "secondary" : "ghost"}
          aria-pressed={reviewing}
          onClick={() => setReviewing(!reviewing)}
        >
          Selected only
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!!query || reviewing}
          onClick={() => change(all ? [] : [...items, ...connected].map(({ key }) => key))}
        >
          <CheckCheckIcon />
          {all ? "Clear all" : "Select all"}
        </Button>
      </div>
      <PermissionSets
        selected={selected}
        keys={new Set([...items, ...connected].map((item) => item.key))}
        change={change}
      />
      <div className="min-w-0 divide-y divide-hairline overflow-hidden rounded-xl border border-hairline">
        {results.map((group) => (
          <PermissionGroup
            key={group.app ?? "connected-tools/"}
            {...group}
            selected={selected}
            change={change}
            reviewing={reviewing}
            reveal={group.searching && results.length === 1}
          />
        ))}
        {!results.length && (
          <p role="status" className="p-8 text-center text-fg-muted">
            {query ? "No matching permissions." : "No permissions selected."}
          </p>
        )}
      </div>
    </div>
  )
}

const presets = Schema.fromJsonString(
  Schema.Array(Schema.Struct({ name: Schema.String, keys: Schema.Array(Schema.String) }))
)
const storage = "envoyos.mcp.permissionSets"

function PermissionSets(
  { selected, keys, change }: {
    selected: ReadonlySet<string>
    keys: ReadonlySet<string>
    change: (keys: Array<string>) => void
  }
) {
  const [name, setName] = useState("")
  const [error, setError] = useState("")
  const [sets, setSets] = useState(() =>
    Option.getOrElse(Schema.decodeOption(presets)(localStorage.getItem(storage) ?? "[]"), () => [])
  )
  function save(next: typeof sets) {
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      setSets(next)
      setName("")
      setError("")
    } catch {
      setError("Couldn’t save permissions on this browser.")
    }
  }

  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-fg-muted">Saved permission sets ({sets.length})</summary>
      <div className="mt-2 grid gap-2 rounded-lg border border-hairline p-3">
        {sets.map((item) => (
          <div key={item.name} className="flex flex-wrap items-center gap-2">
            <span className="mr-auto">{item.name}</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                const valid = item.keys.filter((key) => keys.has(key))
                change(valid)
                setError(
                  valid.length === item.keys.length
                    ? ""
                    : "Some permissions changed. Review this selection before allowing access."
                )
              }}
            >
              Apply
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => save(sets.filter((row) => row !== item))}>
              Delete
            </Button>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <Input
            aria-label="Permission set name"
            maxLength={64}
            placeholder="Set name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button
            type="button"
            size="sm"
            disabled={!selected.size || !name.trim() || sets.some((item) => item.name === name.trim())}
            onClick={() => save([...sets, { name: name.trim(), keys: [...selected] }])}
          >
            Save on this browser
          </Button>
        </div>
        {error && <p role="status">{error}</p>}
      </div>
    </details>
  )
}
