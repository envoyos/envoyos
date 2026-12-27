/**
 * What an MCP client may use, one switch per app or connected account, with the single tools a click away.
 * @stability unstable
 * @since 0.0.1
 */
import { systemApp } from "@envoyos/protocol/Mcp"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/ui/collapsible"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Switch } from "@envoyos/ui/switch"

import {
  type AppPermission,
  type ConnectedPermission,
  permissionCount,
  type PermissionGroup
} from "../model/mcpPermissions.ts"

function Mark({ group }: { group: PermissionGroup }) {
  if ("account" in group) return <ProviderMark provider={group.account.provider} />
  if (group.app === systemApp) return <IdentityMark app="home" size={16} />

  return <AppMark app={group.app} />
}

const kindOf = (item: AppPermission | ConnectedPermission) =>
  "kind" in item && item.kind !== "Tool" ? item.kind : item.write ? "Makes changes" : "Reads"

function Group({ group, name, selected, change }: {
  group: PermissionGroup
  name: string
  selected: ReadonlySet<string>
  change: (keys: ReadonlyArray<string>) => void
}) {
  const keys = group.items.map((item) => item.key)
  const count = keys.filter((key) => selected.has(key)).length
  const without = [...selected].filter((key) => !keys.includes(key))

  return (
    <Collapsible render={<section aria-label={name} />}>
      <div className="flex min-w-0 items-center gap-3 px-3 py-2.5 @min-[480px]:px-4">
        <CollapsibleTrigger className="mx-0 min-w-0 flex-1 text-left text-[13px] text-fg">
          <Mark group={group} />
          <span className="truncate">{name}</span>
          <span className="shrink-0 font-normal text-fg-muted tabular-nums">
            {count === 0 || count === keys.length ? permissionCount(group) : count + " of " + keys.length + " selected"}
          </span>
        </CollapsibleTrigger>
        <Switch
          aria-label={"Allow " + name}
          checked={count > 0}
          onCheckedChange={(on) => change(on ? [...without, ...keys] : without)}
        />
      </div>
      <CollapsiblePanel panelClassName="grid border-t border-hairline bg-panel py-1">
        {"account" in group && (
          <p className="px-3 py-1.5 text-xs text-fg-muted wrap-anywhere @min-[480px]:px-4">
            Account <code>{group.account.target}</code>. The client also gets its saved reports and a summary prompt.
          </p>
        )}
        {group.items.map((item) => (
          <label
            key={item.key}
            className="flex min-w-0 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-hover @min-[480px]:px-4"
          >
            <Checkbox
              aria-label={item.title}
              checked={selected.has(item.key)}
              onCheckedChange={(on) =>
                change(on ? [...selected, item.key] : [...selected].filter((key) => key !== item.key))}
            />
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="wrap-anywhere">{item.title}</span>
              {item.description && <span className="text-xs text-fg-muted wrap-anywhere">{item.description}</span>}
            </span>
            <span className="shrink-0 text-xs text-fg-muted">{kindOf(item)}</span>
          </label>
        ))}
      </CollapsiblePanel>
    </Collapsible>
  )
}

/**
 * Lists the groups an MCP client can be granted, and reports the selected keys through `change`.
 * @internal
 */
export function McpPermissions({ groups, name, selected, change }: {
  groups: ReadonlyArray<PermissionGroup>
  name: (group: PermissionGroup) => string
  selected: ReadonlySet<string>
  change: (keys: ReadonlyArray<string>) => void
}) {
  return (
    <div className="min-w-0 divide-y divide-hairline overflow-hidden rounded-xl border border-hairline">
      {groups.map((group) => (
        <Group key={group.key} group={group} name={name(group)} selected={selected} change={change} />
      ))}
    </div>
  )
}
