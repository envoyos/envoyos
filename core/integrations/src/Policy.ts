/**
 * Admission and response projection shared by previews, syncs and interactive requests.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import type { Transaction } from "@envoyos/database/Database"
import type { bindingPolicy } from "@envoyos/protocol/Integrations"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNotNull, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { reject } from "./Authority.ts"
import { compileRoute } from "./providers/OpenApi.ts"
import { type Operation, operations, registered, validate } from "./providers/Operations.ts"
import { type bindings, callWindows, type connections } from "./Schema.ts"

type GrantAccount = Pick<typeof connections.$inferSelect, "provider" | "scopes" | "routes" | "origin">

/**
 * Returns the operation an account may run for a binding kind, or undefined when its provider, target or granted
 * scopes do not allow it. Google's `drive.file` scope covers server bindings only for an authorized app.
 *
 * @internal
 */
export const available = (account: GrantAccount, kind: string, name: string, appAuthorized: boolean) => {
  if (account.provider === "openapi") {
    const route = account.routes?.find((item) => item.id === name)
    return route && kind === "server" ? compileRoute(route, account.origin) : undefined
  }
  const operation = registered.get(name)

  if (!operation || operation.provider !== account.provider || operation.target !== kind) return undefined

  if (
    account.provider === "google" && !operation.scopes.some((scope) =>
      account.scopes.includes(scope) &&
      (scope !== "https://www.googleapis.com/auth/drive.file" || kind === "account" || appAuthorized)
    )
  ) {
    return undefined
  }

  return operation
}

/**
 * Lists the operation names an account may run for a binding kind.
 *
 * @internal
 */
export const allowedOperations = (account: GrantAccount, kind: string, appAuthorized: boolean) =>
  account.provider === "openapi"
    ? kind === "server" ? account.routes?.map((r) => r.id) ?? [] : []
    : operations.filter((item) => available(account, kind, item.name, appAuthorized)).map((item) => item.name)

/**
 * Installation UUIDs must still be active when the worker resumes. Static application IDs use the host list.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const authorized = Effect.fnUntraced(function*(
  tx: Transaction,
  app: string,
  apps: ReadonlyArray<string>,
  capability?: string
) {
  if (!Schema.is(InstallationId)(app)) return apps.includes(app)

  const [row] = yield* tx.select({ grants: installations.grants }).from(installations).where(and(
    eq(installations.id, app),
    eq(installations.status, "active"),
    eq(installations.healthy, true),
    isNotNull(installations.credential)
  )).for("share")

  return !!row && (!capability || row.grants.includes(capability))
})

/**
 * Only these operations have a single validated mailbox and no other recipients.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const addressed: ReadonlySet<string> = new Set([
  "google.gmail.messages.send",
  "google.gmail.drafts.create",
  "resend.emails.send"
])

/**
 * Reject additional input before asking for approval, charging a call or storing a scheduled input.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const permittedInput = Effect.fnUntraced(function*(
  operation: Operation,
  policy: typeof bindingPolicy.Type,
  request: Schema.JsonObject
) {
  const input = yield* validate(operation, request)
  const { inputFields, destinations } = policy

  if (inputFields && Object.keys(input).some((key) => !inputFields.includes(key))) return yield* reject("Denied")
  if (
    destinations && (!addressed.has(operation.name) || typeof input.to !== "string" || !destinations.includes(input.to))
  ) {
    return yield* reject("Denied")
  }

  return input
})

/**
 * A projection grants whole top-level fields. Scalar values have no named fields and stay hidden.
 *
 * @stability unstable
 * @category transformations
 * @since 0.0.1
 */
export function project(value: Schema.Json, fields?: ReadonlyArray<string>): Schema.Json {
  if (!fields) return value
  if (Array.isArray(value)) return value.map((item) => project(item, fields))
  if (value === null || typeof value !== "object") return null

  return Object.fromEntries(Object.entries(value).filter(([name]) => fields.includes(name)))
}

/**
 * Resets at midnight UTC. The owner admission lock serializes checks and writes across applications.
 * An approval request or duplicate receipt does not consume a call.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dailyRemaining = Effect.fnUntraced(function*(
  tx: Transaction,
  binding: typeof bindings.$inferSelect,
  now: number,
  charge: boolean
) {
  const day = Math.floor(now / 86400000)
  const cap = binding.policy.dailyCalls

  if (charge) {
    const [row] = yield* tx.insert(callWindows).values({ binding: binding.id, day, calls: 1 }).onConflictDoUpdate({
      target: callWindows.binding,
      set: { day, calls: sql`case when ${callWindows.day} = ${day} then ${callWindows.calls}+1 else 1 end` }
    }).returning({ calls: callWindows.calls })

    if (cap !== undefined && row.calls > cap) return yield* reject("Limited")
    return cap === undefined ? null : cap - row.calls
  }

  if (cap === undefined) return null

  const [row] = yield* tx.select().from(callWindows).where(
    and(eq(callWindows.binding, binding.id), eq(callWindows.day, day))
  )

  return Math.max(0, cap - (row?.calls ?? 0))
})

/**
 * User-scoped account slots cannot be delegated to a scheduled subscription or workflow.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const background = Effect.fnUntraced(function*(tx: Transaction, binding: typeof bindings.$inferSelect) {
  if (binding.installationRevision !== null) {
    if (!Schema.is(InstallationId)(binding.app)) return yield* reject("Denied")
    const [app] = yield* tx.select().from(installations).where(eq(installations.id, binding.app))
    if (
      !app?.release.manifest.connections?.some((slot) =>
        slot.scope === "app" &&
        (slot.slot === binding.slot || slot.multiple && binding.slot === slot.slot + "." + binding.connection)
      )
    ) return yield* reject("Denied")
  }
})
