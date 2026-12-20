/**
 * Local capabilities run through the same binding, approval and receipt checks as remote services.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import type { Database } from "@envoyos/database/Database"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Context, Effect, Redacted, Schema } from "effect"

import type { Principal } from "../../Authority.ts"
import { type Credential, empty, type Operation, operation, ProviderError } from "../Contract.ts"

/**
 * Local bindings have no HTTP host or external credential.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const origin = "workspace:workspace"

/**
 * A reconnect must return the same provider account.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const identity = "account"

/**
 * The application is selected by the binding authority.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const kinds = ["workspace"] as const

/**
 * No arbitrary resource or tenant is accepted as a workspace.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const validTarget = (target: string) => target === "self"

/**
 * A random vault reference lets disconnect and suspension invalidate local grants.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = (credential: Credential) =>
  Effect.succeed({ subject: sha256Base64Url(Redacted.value(credential.token)), label: "EnvoyOS" })

/**
 * Only the authenticated owner's app-scoped workspace is available.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = (_credential: Credential, kind: string, cursor?: string) =>
  kind === "workspace" && !cursor ?
    Effect.succeed({ targets: [{ id: "self", kind, label: "Current application" }], next: null }) :
    Effect.fail(new ProviderError({ reason: "Invalid" }))

const id = Uuid

const text = Schema.NonEmptyString.check(Schema.isMaxLength(160))

const definitions = [
  ["applications.current", "Identify the current application.", empty, "read"],
  ["storage.list", "List live object metadata for this app.", empty, "read"],
  [
    "storage.move",
    "Move an object into an existing collection.",
    Schema.Struct({ id, collectionId: Schema.NullOr(id) }),
    "write"
  ],
  ["search.find", "Search authorized resources in this app.", Schema.Struct({ query: text }), "read"],
  ["workflows.list", "Inspect recent workflow states.", empty, "read"],
  ["workflows.report", "Prepare a report for an app resource.", Schema.Struct({ resourceId: id }), "write"],
  [
    "notifications.create",
    "Create an owner inbox item.",
    Schema.Struct({ title: text, summary: Schema.NonEmptyString.check(Schema.isMaxLength(1024)) }),
    "write"
  ],
  ["settings.search", "Inspect search preferences.", empty, "read"],
  ["events.list", "Read recent event references.", empty, "read"]
] as const

/**
 * Server handlers receive only a validated request and verified binding scope.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations: ReadonlyArray<Operation> = definitions.map(([name, description, input, risk]) =>
  operation<Schema.JsonObject>({
    provider: "workspace",
    host: origin,
    name: "workspace." + name,
    description,
    input,
    risk,
    scopes: [name],
    target: "workspace",
    request: () => ({ path: "/" })
  })
)

/**
 * A stable receipt ID lets a local mutation deduplicate interrupted work.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LocalCall {
  readonly actor: Principal
  readonly app: string
  readonly id: string
  readonly operation: string
  readonly input: Schema.JsonObject
}

/**
 * Only the trusted server supplies local actions. Other runtimes deny them by default.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const LocalTools = Context.Reference<(call: LocalCall) => Effect.Effect<Schema.Json, ProviderError, Database>>(
  "@envoyos/integrations/LocalTools",
  { defaultValue: () => () => Effect.fail(new ProviderError({ reason: "Denied" })) }
)
