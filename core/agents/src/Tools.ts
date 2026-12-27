/**
 * One tool registry for agent runs and scoped MCP sessions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { type Principal, reject } from "@envoyos/integrations/Authority"
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Catalogue from "@envoyos/integrations/Catalogue"
import * as Executions from "@envoyos/integrations/executions/Invoke"
import type { BindingGrant, Grant as AgentGrant } from "@envoyos/protocol/Agents"
import type { Invocation } from "@envoyos/protocol/Integrations"
import type { McpRegistration } from "@envoyos/protocol/Mcp"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNotNull } from "drizzle-orm"
import { Effect, Schema } from "effect"

import * as Operations from "./Operations.ts"

/**
 * An agent's tool grant: a connected-account operation or a provided operation. A delegation carries no credentials.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Grant = typeof AgentGrant.Type

/**
 * A connected-account tool as agents and MCP clients hold it. MCP grants carry no tag.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Binding = typeof BindingGrant.Type

const same = (left: Grant, right: Grant) =>
  Operations.isOperation(left)
    ? Operations.isOperation(right) && left.app === right.app && left.operation === right.operation &&
      left.version === right.version
    : !Operations.isOperation(right) && left.binding === right.binding && left.operation === right.operation &&
      left.revision === right.revision && left.target === right.target

/**
 * Every selected tool must keep the original target and binding revision, or the same provided operation version.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function covers(permitted: ReadonlyArray<Grant>, selected: ReadonlyArray<Grant>) {
  return selected.every((item) => permitted.some((entry) => same(entry, item)))
}

/**
 * The connected-account grants among `grants`.
 *
 * @stability unstable
 * @category filters
 * @since 0.0.1
 */
export const bindings = (grants: ReadonlyArray<Binding | Operations.Operation>): ReadonlyArray<Binding> =>
  grants.filter((item): item is Binding => !Operations.isOperation(item))

/**
 * The provided-operation grants among `grants`.
 *
 * @stability unstable
 * @category filters
 * @since 0.0.1
 */
export const operations = (grants: ReadonlyArray<Binding | Operations.Operation>) =>
  grants.filter(Operations.isOperation)

/**
 * Rechecks every target before releasing a checkpoint or dispatching a tool. A provided operation needs an installed
 * app holding a granted link to it, so the agents of a static app cannot hold one.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authorize = Effect.fnUntraced(
  function*(
    tx: Transaction,
    principal: Principal,
    app: string,
    grants: ReadonlyArray<Binding | Operations.Operation>,
    source: "agent" | "mcp" | "program" = "agent"
  ) {
    if (!principal.apps.includes(app)) return yield* reject("Denied")

    const connected = bindings(grants)
    const provided = operations(grants)

    if (Schema.is(InstallationId)(app)) {
      const [current] = yield* tx.select({ grants: installations.grants }).from(installations).where(and(
        eq(installations.id, app),
        eq(installations.status, "active"),
        isNotNull(installations.credential),
        eq(installations.healthy, true)
      )).for("share")

      if (
        !current ||
        (source === "agent" &&
          (!current.grants.includes("agents.run") || !current.grants.includes("intelligence.use"))) ||
        (connected.length && !current.grants.includes("connections.execute"))
      ) return yield* reject("Denied")
    }

    for (const item of connected) {
      const { binding } = yield* Bindings.resolve(tx, principal, app, item.binding, item.revision, item.operation)

      if (binding.target !== item.target) return yield* reject("Denied")
    }

    if (provided.length && source !== "agent") return yield* reject("Denied")

    yield* Operations.authorize(tx, app, provided)
  }
)

/**
 * Discover only delegated tools whose underlying account and slot remain active.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Tools.list")(
  function*(principal: Principal, app: string, grants: ReadonlyArray<Binding>) {
    const current = yield* Bindings.list(principal, app)
    const permitted = grants.filter((item) =>
      current.some((slot) =>
        slot.id === item.binding && slot.revision === item.revision && slot.target === item.target &&
        slot.operations.includes(item.operation)
      )
    )
    const extra = permitted.some((item) => item.operation.startsWith("openapi."))
      ? yield* Catalogue.imported(principal.owner)
      : []
    const catalogue = Catalogue.search("", new Set(permitted.map((item) => item.operation)), extra)

    return yield* Effect.forEach(permitted, (item) => Effect.gen(function*() {
      const operation = catalogue.find((entry) => entry.name === item.operation)

      if (!operation) return yield* reject("Missing")

      const { input, output } = yield* Catalogue.describe(operation.name, undefined, extra)

      return { ...item, description: operation.description, risk: operation.risk, input, output }
    }))
  }
)

/**
 * Approval and reconciliation use the same execution ledger as direct application actions. `changes` is the mode the
 * owner gave an MCP client. An agent always asks.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const invoke = Effect.fn("Tools.invoke")(function*(
  principal: Principal,
  app: string,
  grants: ReadonlyArray<Binding | Operations.Operation>,
  request: typeof Invocation.Type,
  source: "mcp" | "agent" | "program" = "mcp",
  changes: typeof McpRegistration.Type["changes"] = "ask"
) {
  const grant = bindings(grants).find((item) =>
    item.binding === request.binding && item.revision === request.revision && item.operation === request.operation
  )

  if (!grant) return yield* reject("Denied")

  const db = yield* Database

  yield* db.transaction((tx) => authorize(tx, principal, app, [grant], source))

  return yield* Executions.invoke(principal, app, request, source, undefined, changes)
})
