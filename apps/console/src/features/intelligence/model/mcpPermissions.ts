/**
 * Pin consent choices to the app release or account grant the owner reviewed.
 * @stability unstable
 * @since 0.0.1
 */
import type { mcpRegistration } from "@envoyos/protocol/Mcp"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { type Entry, humanize } from "../../../lib/records.ts"

type Operation = typeof mcpRegistration.Type["grants"][number]

/** @internal */
export function applicationPermissions(rows: ReadonlyArray<Entry>) {
  return rows.flatMap(({ app, name, revision, kind, description, access }) => {
    if (
      typeof app !== "string" || typeof name !== "string" || typeof revision !== "number" ||
      (kind !== "Tool" && kind !== "Resource" && kind !== "Prompt" && kind !== "Skill" && kind !== "Setup") ||
      (access !== "read" && access !== "write")
    ) return []

    const title = humanize(name.slice(name.indexOf(".") + 1).replace(/^(resource|prompt|skill)\./, ""))

    return [
      {
        key: app + "/" + revision + "/" + name,
        app,
        name,
        revision,
        kind,
        title,
        description: String(description ?? ""),
        write: access === "write"
      } as const
    ]
  })
}

/** @internal */
export function connectedPermissions(rows: ReadonlyArray<Entry>) {
  return rows.flatMap(({ id, app, revision, target, active, operations, expires }) => {
    if (
      !active || !Schema.is(BindingId)(id) || typeof app !== "string" || typeof revision !== "number" ||
      typeof target !== "string" || !Array.isArray(operations) || (typeof expires === "number" && expires <= Date.now())
    ) return []

    return operations.flatMap((operation: unknown) => {
      if (typeof operation !== "string") return []

      const grant: Operation = { app, binding: id, revision, target, operation }

      return [{ key: JSON.stringify([id, revision, target, operation]), grant, title: humanize(operation) }]
    })
  })
}

/** @internal */
export type AppPermission = ReturnType<typeof applicationPermissions>[number]

/** @internal */
export type ConnectedPermission = ReturnType<typeof connectedPermissions>[number]
