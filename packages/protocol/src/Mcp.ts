/**
 * Owner-managed scoped client registration and activity contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { BindingId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { BindingGrant } from "./Agents.ts"

const native = Schema.Literals(["read", "write"])

const scope = Schema.Struct({
  revision: Schema.optionalKey(Schema.Int),
  app: Schema.NonEmptyString.check(Schema.isMaxLength(63)),
  native: Schema.optionalKey(native),
  content: Schema.optionalKey(Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(192))),
  tools: Schema.optionalKey(Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(250))),
  resources: Schema.Boolean,
  prompts: Schema.Boolean
})

/**
 * Most apps and operations one MCP client consent may grant.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const consentLimits = { apps: 50, operations: 250 } as const

const policies = Schema.Array(scope).check(Schema.isMaxLength(consentLimits.apps))

/**
 * The app ID that groups EnvoyOS's own tools in the MCP catalogue. No installed app can take it.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const systemApp = "system"

/**
 * A read-only tool of EnvoyOS itself, granted by name.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SystemTool = Schema.Literals([
  "system.apps",
  "system.runs",
  "system.logs",
  "system.metrics",
  "system.storage",
  "system.backups"
])

/**
 * What each of EnvoyOS's own tools does, for the client that calls it and for the owner who grants it.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const systemTools: ReadonlyArray<{ readonly name: typeof SystemTool.Type; readonly description: string }> = [
  { name: "system.apps", description: "List the installed apps with their version, status and health." },
  { name: "system.runs", description: "List the 50 latest background runs with their status and failure reason." },
  {
    name: "system.logs",
    description: "Search recent logs. Returns up to 100 entries, newest first, without request or response bodies."
  },
  {
    name: "system.metrics",
    description: "Read the key numbers of one monitoring panel, such as health, database or workflows."
  },
  { name: "system.storage", description: "Show how much storage each app uses and its limit, in bytes." },
  {
    name: "system.backups",
    description:
      "Show the latest backups. A status is -1 when absent, 0 when failing, 1 when fresh and 2 when stale. Times are Unix milliseconds."
  }
]

/**
 * Whether a client's changes run at once or wait for the owner. Under `allow`, an operation its provider always asks
 * for, a publication and a deletion still wait.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Changes = Schema.Literals(["allow", "ask"])

const id = Uuid

/**
 * The owner approves a pending authorization request and chooses whether it can renew. At least one scope or system
 * tool is needed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const McpRegistration = Schema.Struct({
  request: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/)),
  ongoing: Schema.Boolean,
  scopes: policies,
  system: Schema.Array(SystemTool).check(Schema.isUnique()),
  changes: Changes,
  discovery: Schema.Literals(["direct", "dynamic"]),
  grants: Schema.Array(Schema.Struct({ ...BindingGrant.fields, app: scope.fields.app })).check(
    Schema.isMaxLength(consentLimits.operations)
  )
})

/**
 * Display fields deliberately exclude the token and its digest. `writes` is false for a client that can only read, so
 * its `changes` mode does not apply.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Client = Schema.Struct({
  id,
  name: Schema.String,
  clientId: Schema.String,
  lastUsed: Schema.NullOr(Schema.Int),
  scopes: policies,
  system: McpRegistration.fields.system,
  changes: Changes,
  writes: Schema.Boolean,
  discovery: McpRegistration.fields.discovery,
  audience: Schema.String,

  created: Schema.Int,
  expires: Schema.Int,
  revoked: Schema.Boolean
})

/**
 * A session is addressed through a separate management ID.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Session = Schema.Struct({
  id,
  client: id,
  started: Schema.Int,
  expires: Schema.Int,
  closed: Schema.Boolean
})

/**
 * Activity entries expose trace references and decisions without request content.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Activity = Schema.Struct({
  id,
  client: id,
  started: Schema.Int,
  binding: Schema.NullOr(BindingId),
  operation: Schema.String,
  trace: Schema.String,
  state: Schema.String
})
