/**
 * Pin consent choices to the app release or account grant the owner reviewed.
 * @stability unstable
 * @since 0.0.1
 */
import type { CatalogueItem } from "@envoyos/api/Mcp"
import type { mcpRegistration } from "@envoyos/protocol/Mcp"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Option, Schema } from "effect"

import { humanize } from "../../../lib/records.ts"
import type { AgentBinding } from "./agentAccess.ts"

type Operation = typeof mcpRegistration.Type["grants"][number]

const bindingId = Schema.decodeUnknownOption(BindingId)

/** @internal */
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

/** @internal */
export function connectedPermissions(rows: ReadonlyArray<AgentBinding>) {
  return rows.flatMap(({ id, app, revision, target, active, operations }) =>
    !active ? [] : Option.match(bindingId(id), {
      onNone: () => [],
      onSome: (binding) =>
        operations.map((operation) => {
          const grant: Operation = { app, binding, revision, target, operation }

          return { key: JSON.stringify([binding, revision, target, operation]), grant, title: humanize(operation) }
        })
    })
  )
}

/** @internal */
export type AppPermission = ReturnType<typeof applicationPermissions>[number]

/** @internal */
export type ConnectedPermission = ReturnType<typeof connectedPermissions>[number]
