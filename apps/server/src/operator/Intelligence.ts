/**
 * Operator commands for AI models and budgets, agents, skills, memory and MCP clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Library from "@envoyos/agents/library/Context"
import * as Memory from "@envoyos/agents/library/Memory"
import * as Agents from "@envoyos/agents/Runs"
import * as Budgets from "@envoyos/ai/Budgets"
import * as Compare from "@envoyos/ai/evaluations/Compare"
import * as Models from "@envoyos/ai/Models"
import * as Reports from "@envoyos/ai/Reports"
import * as Mcp from "@envoyos/mcp/Clients"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import { AgentRunId } from "@envoyos/sdk/Identifiers"
import { Console, Effect } from "effect"
import { Argument, Command } from "effect/cli"

import { id } from "./Arguments.ts"
import { asOwner, withPrincipal } from "./Owner.ts"

const agentRun = Argument.String("id").pipe(Argument.withSchema(AgentRunId))

/**
 * The `ai` command group.
 *
 * @internal
 */
export const ai = Command.make("ai").pipe(Command.withSubcommands([
  Command.make("providers", {}, () => Console.log(JSON.stringify(Profiles.Provider.literals))),
  Command.make(
    "models",
    {},
    () => withPrincipal((actor) => Models.list(actor).pipe(Effect.map((rows) => rows.map((row) => row.model))))
  ),
  Command.make("profiles", {}, () => withPrincipal(Models.list)),
  Command.make("budgets", {}, () => withPrincipal(Budgets.list)),
  Command.make("costs", {}, () => withPrincipal((actor) => Reports.costs(actor))),
  Command.make("evaluations", {}, () => withPrincipal(Compare.history)),
  Command.make("requests", {}, () => withPrincipal(Budgets.usage)),
  Command.make("inspect", { id }, ({ id }) => withPrincipal((actor) => Reports.inspect(actor, id)))
]))

/**
 * The `agents` command group.
 *
 * @internal
 */
export const agents = Command.make("agents").pipe(Command.withSubcommands([
  Command.make("list", {}, () => withPrincipal((actor) => Agents.list(actor))),
  Command.make("runs", {}, () => withPrincipal((actor) => Agents.history(actor))),
  Command.make("inspect", { id: agentRun }, ({ id }) => withPrincipal((actor) => Agents.inspect(actor, id))),
  Command.make("cancel", { id: agentRun }, ({ id }) => withPrincipal((actor) => Agents.cancel(actor, id))),
  Command.make("stop", {}, () => withPrincipal((actor) => Agents.stop(actor, true))),
  Command.make("resume", {}, () => withPrincipal((actor) => Agents.stop(actor, false)))
]))

/**
 * The `mcp` command group.
 *
 * @internal
 */
export const mcp = Command.make("mcp").pipe(Command.withSubcommands([
  Command.make("clients", {}, () => asOwner(Mcp.list)),
  Command.make("grants", {}, () => asOwner((owner) => Mcp.grants(owner))),
  Command.make("tools", { id }, ({ id }) => asOwner((owner, apps) => Mcp.tools(owner, apps, id))),
  Command.make("sessions", {}, () => asOwner((owner) => Mcp.sessions(owner))),
  Command.make("history", {}, () => asOwner((owner) => Mcp.history(owner)))
]))

/**
 * The `skills` command group.
 *
 * @internal
 */
export const skills = Command.make("skills").pipe(Command.withSubcommands([
  Command.make("list", {}, () => withPrincipal((actor) => Library.list(actor).pipe(Effect.map((rows) =>
    rows.map(
      ({ kind, name, revision, enabled }) => ({ kind, name, revision, enabled })
    )
  ))))
]))

/**
 * The `memory` command group.
 *
 * @internal
 */
export const memory = Command.make("memory").pipe(Command.withSubcommands([
  Command.make("list", {}, () => withPrincipal(Memory.inventory))
]))
