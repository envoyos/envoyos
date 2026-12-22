/**
 * Pin consent choices to the app release or account grant the owner reviewed.
 * @stability unstable
 * @since 0.0.1
 */
import type { CatalogueItem } from "@envoyos/api/Mcp"
import type { mcpRegistration } from "@envoyos/protocol/Mcp"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Option, Schema } from "effect"

import { humanize } from "../../../lib/humanize.ts"
import type { AgentBinding } from "./agentAccess.ts"

type McpGrant = typeof mcpRegistration.Type["grants"][number]

const bindingId = Schema.decodeUnknownOption(BindingId)

/**
 * The tools, resources, prompts and skills of each app release, keyed by app, revision and name so consent stays pinned to the release the owner reviewed.
 * @internal
 */
export function applicationPermissions(rows: ReadonlyArray<typeof CatalogueItem.Type>) {
  return rows.map(({ app, name, revision, kind, description, access }) => ({
    key: app + "/" + revision + "/" + name,
    app,
    name,
    revision,
    kind,
    title: humanize(name.slice(name.indexOf(".") + 1).replace(/^(resource|prompt|skill)\./, "")),
    description,
    write: access === "write"
  }))
}

/**
 * The operations of each active account binding, keyed by binding, revision, target and operation. Bindings with an invalid ID are left out.
 * @internal
 */
export function connectedPermissions(rows: ReadonlyArray<AgentBinding>) {
  return rows.flatMap(({ id, app, revision, target, active, operations }) =>
    !active ? [] : Option.match(bindingId(id), {
      onNone: () => [],
      onSome: (binding) =>
        operations.map((operation) => {
          const grant: McpGrant = { app, binding, revision, target, operation }

          return { key: JSON.stringify([binding, revision, target, operation]), grant, title: humanize(operation) }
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
