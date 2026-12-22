/**
 * Operator commands for integration providers, connections, bindings, webhooks and syncs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Catalogue from "@envoyos/integrations/Catalogue"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import { list as listConnections } from "@envoyos/integrations/connections/Metadata"
import { history } from "@envoyos/integrations/executions/History"
import * as Health from "@envoyos/integrations/Health"
import * as Sync from "@envoyos/integrations/Sync"
import * as Webhooks from "@envoyos/integrations/webhooks/Endpoints"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Console, Effect } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { id } from "./Arguments.ts"
import { asOwner, asOwnerTransaction, withPrincipal } from "./Owner.ts"

/**
 * The `integrations` command group.
 *
 * @internal
 */
export const integrations = Command.make("integrations").pipe(Command.withSubcommands([
  Command.make("providers", {}, () => Console.log(JSON.stringify(Catalogue.providers))),
  Command.make(
    "operations",
    { query: Flag.String("query").pipe(Flag.withDefault("")) },
    ({ query }) => Console.log(JSON.stringify(Catalogue.search(query)))
  ),
  Command.make(
    "describe",
    { name: Argument.String("name") },
    ({ name }) => Catalogue.describe(name).pipe(Effect.flatMap((value) => Console.log(JSON.stringify(value))))
  ),
  Command.make("history", {}, () => asOwner((owner) => history(owner)))
]))

/**
 * The `connections` command group.
 *
 * @internal
 */
export const connections = Command.make("connections").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((owner) => listConnections(owner))),
  Command.make("inspect", { id }, ({ id }) => asOwner((owner) => listConnections(owner, id))),
  Command.make("test", { id }, ({ id }) => withPrincipal((actor) => Health.test(actor, id))),
  Command.make("disconnect", { id }, ({ id }) => withPrincipal((actor) => disconnectConnection(actor, id)))
]))

/**
 * The `bindings` command group.
 *
 * @internal
 */
export const bindings = Command.make("bindings").pipe(Command.withSubcommands([
  Command.make("list", {}, () => withPrincipal((actor) => Bindings.list(actor))),
  Command.make(
    "revoke",
    { id: Argument.String("id").pipe(Argument.withSchema(BindingId)), revision: Flag.Int("revision") },
    ({ id, revision }) => withPrincipal((actor) => Bindings.revoke(actor, id, revision))
  )
]))

/**
 * The `webhooks` command group.
 *
 * @internal
 */
export const webhooks = Command.make("webhooks").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwnerTransaction(Webhooks.list())),
  Command.make("deliveries", { id }, ({ id }) => asOwnerTransaction(Webhooks.history(id))),
  Command.make(
    "replay",
    { id, action: Flag.Literals("action", ["retry", "confirmed", "absent"]) },
    ({ id, action }) => asOwnerTransaction(Webhooks.replay(id, action))
  )
]))

/**
 * The `syncs` command group.
 *
 * @internal
 */
export const syncs = Command.make("syncs").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((owner) => Sync.list(owner))),
  ...(["pause", "refresh"] as const).map((action) =>
    Command.make(action, { id }, ({ id }) => withPrincipal((actor) => Sync.change(actor, id, action)))
  )
]))
