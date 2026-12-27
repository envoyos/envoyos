/**
 * Pin consent choices to the app release or account grant the owner reviewed.
 * @stability unstable
 * @since 0.0.1
 */
import type { CatalogueItem } from "@envoyos/api/Mcp"
import type { McpRegistration } from "@envoyos/protocol/Mcp"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Option, Schema } from "effect"

import { humanize } from "../../../lib/humanize.ts"
import type { ToolOperation } from "../../connections/model/toolOperation.ts"
import type { AgentBinding } from "./agentAccess.ts"

type McpGrant = typeof McpRegistration.Type["grants"][number]

const bindingId = Schema.decodeUnknownOption(BindingId)

/**
 * The tools, resources, prompts and skills of each app release, keyed by app, revision and name so consent stays pinned
 * to the release the owner reviewed. `write` marks a tool that changes something. A setup request changes nothing until
 * the owner completes it.
 * @internal
 */
export function applicationPermissions(rows: ReadonlyArray<typeof CatalogueItem.Type>) {
  return rows.map(({ app, name, revision, kind, description, access }) => ({
    key: app + "/" + revision + "/" + name,
    app,
    name,
    revision,
    kind,
    title: humanize(name.slice(name.indexOf(".") + 1).replace(/^(resource|prompt|skill|setup)\./, "")),
    description,
    write: kind === "Tool" && access === "write"
  }))
}

/**
 * The operations of each active account binding, keyed by binding, revision, target and operation. Bindings with an
 * invalid ID are left out. An operation the catalogue does not list counts as a change.
 * @internal
 */
export function connectedPermissions(
  rows: ReadonlyArray<AgentBinding>,
  catalogue: ReadonlyArray<Pick<ToolOperation, "name" | "description" | "risk">>
) {
  const operations = new Map(catalogue.map((item) => [item.name, item]))

  return rows.flatMap((row) =>
    !row.active ? [] : Option.match(bindingId(row.id), {
      onNone: () => [],
      onSome: (binding) =>
        row.operations.map((operation) => {
          const { app, revision, target, provider } = row
          const grant: McpGrant = { app, binding, revision, target, operation }

          return {
            key: JSON.stringify([binding, revision, target, operation]),
            grant,
            provider,
            title: humanize(operation),
            description: operations.get(operation)?.description ?? "",
            write: operations.get(operation)?.risk !== "read"
          }
        })
    })
  )
}

/**
 * One app release permission an MCP client can be granted.
 * @internal
 */
export type AppPermission = ReturnType<typeof applicationPermissions>[number]

/**
 * One account binding operation an MCP client can be granted.
 * @internal
 */
export type ConnectedPermission = ReturnType<typeof connectedPermissions>[number]

/**
 * What one switch on the consent page grants: everything an app offers, or everything an app may do with one
 * connected account.
 * @internal
 */
export type PermissionGroup =
  | { readonly key: string; readonly app: string; readonly items: ReadonlyArray<AppPermission> }
  | {
    readonly key: string
    readonly account: { readonly app: string; readonly provider: string; readonly target: string }
    readonly items: ReadonlyArray<ConnectedPermission>
  }

/**
 * The consent page's rows: one per app in catalogue order, then one per connected account.
 * @internal
 */
export function permissionGroups(
  native: ReadonlyArray<AppPermission>,
  connected: ReadonlyArray<ConnectedPermission>
): ReadonlyArray<PermissionGroup> {
  const apps = [...new Set(native.map((item) => item.app))]
  const bindings = [...new Set(connected.map((item) => item.grant.binding))]

  return [
    ...apps.map((app) => ({ key: app, app, items: native.filter((item) => item.app === app) })),
    ...bindings.map((binding) => {
      const items = connected.filter((item) => item.grant.binding === binding)
      const [{ grant: { app, target }, provider }] = items

      return { key: binding, account: { app, provider, target }, items }
    })
  ]
}

/**
 * How many tools a group holds, and how much guidance and setup comes with them, such as "27 tools and 13 guides".
 * Resources, prompts and skills all tell the client how to use an app, so they count as guides.
 * @internal
 */
export function permissionCount({ items }: PermissionGroup) {
  const setups = items.filter((item) => "kind" in item && item.kind === "Setup").length
  const tools = items.filter((item) => !("kind" in item) || item.kind === "Tool").length
  const parts = [
    [tools, "tool"],
    [items.length - tools - setups, "guide"],
    [setups, "account setup"]
  ] as const

  return new Intl.ListFormat("en").format(
    parts.filter(([size]) => size > 0).map(([size, word]) => size + " " + word + (size === 1 ? "" : "s"))
  )
}

const names = (all: ReadonlyArray<string>) => {
  const unique = [...new Set(all)]

  return new Intl.ListFormat("en").format(
    unique.length > 4 ? [...unique.slice(0, 3), unique.length - 3 + " more"] : unique
  )
}

/**
 * One sentence that says what the client can reach, from the names of the groups it can change and only read.
 * @internal
 */
export function reachSentence(
  client: string,
  { changes, reads }: { readonly changes: ReadonlyArray<string>; readonly reads: ReadonlyArray<string> }
) {
  if (!changes.length && !reads.length) return client + " can reach nothing yet."
  if (!changes.length) return client + " can only read " + names(reads) + "."

  return client + " can read and change " + names(changes) + (reads.length ? ", and read " + names(reads) : "") + "."
}
