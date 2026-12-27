/**
 * The connections domain's actions for accounts and app access: pure transitions over the world, named
 * `connections.<verb>`. Write handlers and the panel use the same ones, so both replay after a reload. Tool requests
 * and flows are in `tools.ts`, webhooks in `webhooks.ts`; `connectionsActions` lists all three.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Conflict, Missing } from "@envoyos/sdk/Errors"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import {
  type Account,
  type Binding,
  importedOperations,
  type ImportedRoute,
  targetLabelOf
} from "../world/connections.ts"
import { localId } from "../world/localIds.ts"
import type { World } from "../world/World.ts"
import { type JsonObject, next, type Outcome, replace, update } from "./connectionsChange.ts"
import { flowActions } from "./flows.ts"
import { toolActions } from "./tools.ts"
import { webhookActions } from "./webhooks.ts"

const minute = 60_000

const findAccount = (world: World, id: string) => {
  const account = world.connections.accounts.find((item) => item.id === id)
  return account ? Result.succeed(account) : Result.fail(new Missing({}))
}

const setAccount = (world: World, id: string, change: (account: Account) => Account, name: string) =>
  Result.flatMap(findAccount(world, id), () =>
    Store.change(
      update(world, ({ accounts }) => ({ accounts: replace(accounts, id, change) })),
      { resource: "connection", id, name }
    ))

// --- Accounts -----------------------------------------------------------------------------------------------------

/**
 * Finish connecting a new account, as the provider's callback or a token form does. `oauth` says how it signed in.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const connectAccount = Store.defineAction(
  "connections.connectAccount",
  (world: World, provider: string, label: string, origin: string, oauth: boolean) => {
    const id = previewId("account", next(world))
    const account: Account = {
      id,
      provider,
      subject: provider === "workspace" ? "workspace" : label.toLowerCase().replaceAll(" ", "-"),
      oauth,
      origin,
      label,
      description: "",
      revision: 1,
      scopes: ["read"],
      state: "active",
      health: "healthy",
      expires: null,
      checked: world.now,
      lastUsed: null,
      createdAt: world.now,
      rotatedAt: world.now,
      credentialUsedAt: null,
      revocation: null,
      failures: 0,
      cooldown: null,
      environment: "production"
    }

    return Store.change(
      update(world, ({ accounts, sequence }) => ({ accounts: [account, ...accounts], sequence: sequence + 1 })),
      { resource: "connection", id, name: "connection.created" }
    )
  }
)

/**
 * Sign an account in again: it becomes active and healthy with a new credential.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const reauthorizeAccount = Store.defineAction(
  "connections.reauthorize",
  (world: World, id: string) =>
    setAccount(world, id, (account) => ({
      ...account,
      state: "active",
      health: "healthy",
      failures: 0,
      cooldown: null,
      revocation: null,
      revision: account.revision + 1,
      rotatedAt: world.now,
      checked: world.now
    }), "connection.reauthorized")
)

/**
 * Expire an account's consent, so it needs signing in again.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const expireAccount = Store.defineAction("connections.expire", (world: World, id: string) =>
  setAccount(
    world,
    id,
    (account) => ({ ...account, state: "reauthorize", health: "consent", checked: world.now }),
    "connection.expired"
  ))

/**
 * Put an account into backoff after failed provider calls.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const degradeAccount = Store.defineAction(
  "connections.degrade",
  (world: World, id: string) =>
    setAccount(world, id, (account) => ({
      ...account,
      health: "degraded",
      failures: account.failures + 3,
      cooldown: world.now + 4 * minute,
      checked: world.now
    }), "connection.degraded")
)

/**
 * Check an account's health. An active account that is not in backoff reads healthy.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const testAccount = Store.defineAction(
  "connections.test",
  (world: World, id: string) =>
    setAccount(world, id, (account) => ({
      ...account,
      health: account.state !== "active" ? account.health : account.cooldown === null ? "healthy" : account.health,
      checked: world.now
    }), "connection.checked")
)

/**
 * Rename an account.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const renameAccount = Store.defineAction(
  "connections.rename",
  (world: World, id: string, label: string, description: string) =>
    setAccount(world, id, (account) => ({ ...account, label, description }), "connection.renamed")
)

/**
 * Disconnect an account. Its bindings stop working.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const disconnectAccount = Store.defineAction(
  "connections.disconnect",
  (world: World, id: string) =>
    Result.flatMap(findAccount(world, id), () =>
      Store.change(
        update(world, ({ accounts, bindings }) => ({
          accounts: replace(accounts, id, (account) => ({
            ...account,
            state: "disconnected",
            health: "disconnected",
            revocation: "owner"
          })),
          bindings: bindings.map((binding) =>
            binding.connection === id ? { ...binding, active: false, operations: [] } : binding
          )
        })),
        { resource: "connection", id, name: "connection.disconnected" }
      ))
)

// --- Bindings -----------------------------------------------------------------------------------------------------

/**
 * Bind an account to an app slot, or change the slot's binding. A `revision` that is not the binding's current one
 * is stale and fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const createBinding = Store.defineAction(
  "connections.bind",
  (
    world: World,
    request: {
      readonly app: string
      readonly slot: string
      readonly connection: string
      readonly kind: string
      readonly target: string
      readonly operations: ReadonlyArray<string>
      readonly policy?: JsonObject
      readonly revision?: number
      readonly setup?: string
    }
  ): Result.Result<Store.Change<World>, Missing | Conflict> =>
    Result.flatMap(findAccount(world, request.connection), (account) => {
      const current = world.connections.bindings.find((item) => item.app === request.app && item.slot === request.slot)
      if (request.revision !== undefined && current?.revision !== request.revision) {
        return Result.fail(new Conflict({}))
      }
      const id = current?.id ?? BindingId.make(previewId("binding", next(world)))
      const binding: Binding = {
        id,
        app: request.app,
        slot: request.slot,
        environment: "production",
        connection: account.id,
        connectionRevision: account.revision,
        kind: request.kind,
        target: request.target,
        targetLabel: targetLabelOf(account, request.kind, Math.max(0, Number(request.target) - 12_345_678) || 0),
        revision: (current?.revision ?? 0) + 1,
        ...request.policy ? { policy: request.policy as Binding["policy"] & object } : {},
        active: true,
        provider: account.provider,
        operations: [...request.operations]
      }

      return Store.change(
        update(world, ({ bindings, setups, sequence }) => ({
          bindings: current ? replace(bindings, id, () => binding) : [binding, ...bindings],
          setups: setups.map((setup) => setup.id === request.setup ? { ...setup, state: "approved" as const } : setup),
          sequence: sequence + 1
        })),
        { resource: "binding", id, name: current ? "binding.changed" : "binding.created" },
        ...request.setup ? [{ resource: "application", id: request.app, name: "setup.approved" }] : []
      )
    })
)

/**
 * Revoke a binding, or only one of its operations. A stale `revision` fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const removeBinding = Store.defineAction(
  "connections.unbind",
  (world: World, id: string, revision: number, operation: string | null): Outcome<Missing | Conflict> => {
    const binding = world.connections.bindings.find((item) => item.id === id)
    if (!binding) return Result.fail(new Missing({}))
    if (binding.revision !== revision) return Result.fail(new Conflict({}))

    // A grant that is off keeps what it reached, not what it could do, as the server does.
    const operations = operation === null ? [] : binding.operations.filter((item) => item !== operation)

    return Store.change(
      update(world, ({ bindings }) => ({
        bindings: replace(bindings, id, (item) => ({
          ...item,
          operations,
          revision: item.revision + 1,
          active: operations.length > 0
        }))
      })),
      { resource: "binding", id, name: "binding.revoked" }
    )
  }
)

/**
 * An app asks the owner to set up an account for `slot`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const requestSetup = Store.defineAction(
  "connections.requestSetup",
  (world: World, app: string, slot: string) => {
    const id = localId("setup", next(world))

    return Store.change(
      update(world, ({ setups, sequence }) => ({
        setups: [{
          id,
          app,
          slot,
          url: "/bindings?setup=" + id,
          expires: world.now + 60 * minute,
          state: "pending" as const
        }, ...setups],
        sequence: sequence + 1
      })),
      { resource: "application", id: app, name: "setup.requested" }
    )
  }
)

/**
 * Deny an app's setup request.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const denySetup = Store.defineAction("connections.denySetup", (world: World, id: string) => {
  const setup = world.connections.setups.find((item) => item.id === id)
  if (!setup) return Result.fail(new Missing({}))

  return Store.change(
    update(world, ({ setups }) => ({ setups: replace(setups, id, (item) => ({ ...item, state: "denied" as const })) })),
    { resource: "application", id: setup.app, name: "setup.denied" }
  )
})

/**
 * Import operations from an OpenAPI document as a new account with its own tools. `oauth` marks an account the owner
 * signed in to rather than one holding an API key.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const importApi = Store.defineAction(
  "connections.importApi",
  (world: World, label: string, origin: string, selected: ReadonlyArray<ImportedRoute>, oauth: boolean) =>
    Result.map(connectAccount.apply(world, "openapi", label, origin, oauth), ({ world: connected, events }) => ({
      world: update(connected, ({ imported, routes }) => ({
        imported: [...importedOperations(selected), ...imported],
        routes: [...selected, ...routes]
      })),
      events
    }))
)

// --- Whole domain -------------------------------------------------------------------------------------------------

/**
 * Forget every account, binding, request, flow, sync and webhook, so each Connections page shows its empty state.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const clearConnections = Store.defineAction(
  "connections.clear",
  (world: World) =>
    Store.change(update(world, () => ({
      accounts: [],
      bindings: [],
      setups: [],
      imported: [],
      routes: [],
      packages: [],
      flows: [],
      flowInputs: {},
      executions: [],
      syncs: [],
      webhooks: [],
      histories: []
    })))
)

/**
 * Every connections action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const connectionsActions: ReadonlyArray<Store.AnyAction<World>> = [
  connectAccount,
  reauthorizeAccount,
  expireAccount,
  degradeAccount,
  testAccount,
  renameAccount,
  disconnectAccount,
  importApi,
  createBinding,
  removeBinding,
  requestSetup,
  denySetup,
  clearConnections,
  ...toolActions,
  ...flowActions,
  ...webhookActions
]
