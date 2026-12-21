/**
 * Local workflow administration using trusted database credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import * as Library from "@envoyos/agents/library/Context"
import * as Memory from "@envoyos/agents/library/Memory"
import * as Agents from "@envoyos/agents/Runs"
import { AIConfig } from "@envoyos/ai/AIConfig"
import * as Budgets from "@envoyos/ai/Budgets"
import { AIError } from "@envoyos/ai/Errors"
import * as Compare from "@envoyos/ai/evaluations/Compare"
import * as Models from "@envoyos/ai/Models"
import * as Reports from "@envoyos/ai/Reports"
import { uuid } from "@envoyos/api/Contract"
import { execute as deployApplication } from "@envoyos/applications/Deployment"
import { Conflict } from "@envoyos/applications/Registry"
import { ReleaseError } from "@envoyos/applications/Release"
import { CurrentTransaction, Database, withTransaction } from "@envoyos/database/Database"
import { catalogue, EventError } from "@envoyos/events/Events"
import * as History from "@envoyos/events/History"
import * as Replay from "@envoyos/events/Replay"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { IntegrationError, type Principal } from "@envoyos/integrations/Authority"
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Catalogue from "@envoyos/integrations/Catalogue"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import { list as listConnections } from "@envoyos/integrations/connections/Metadata"
import { history } from "@envoyos/integrations/executions/History"
import * as Health from "@envoyos/integrations/Health"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import * as OutboundHttp from "@envoyos/integrations/OutboundHttp"
import * as Sync from "@envoyos/integrations/Sync"
import * as Webhooks from "@envoyos/integrations/webhooks/Endpoints"
import * as Mcp from "@envoyos/mcp/Clients"
import * as Channels from "@envoyos/notifications/Channels"
import * as Inbox from "@envoyos/notifications/Inbox"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import { HostAlert } from "@envoyos/protocol/DiagnosticsHost"
import { platformVersion } from "@envoyos/protocol/Version"
import { Missing } from "@envoyos/sdk/Errors"
import { AgentRunId, BindingId, DeviceId, type OwnerId, RunId } from "@envoyos/sdk/Identifiers"
import { pendingRemoval } from "@envoyos/search/External"
import { SearchConfig } from "@envoyos/search/SearchConfig"
import { retireStorage } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import * as Approvals from "@envoyos/workflows/Approvals"
import { JobError, jobs } from "@envoyos/workflows/Jobs"
import * as Machines from "@envoyos/workflows/Machines"
import * as Runs from "@envoyos/workflows/Runs"
import * as Schedules from "@envoyos/workflows/Schedules"
import { ScheduleError } from "@envoyos/workflows/scheduling/Recurrence"
import { isNull } from "drizzle-orm"
import { Clock, Console, Effect, Layer, Option, Schema, Stdio, Stream } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { randomUUID } from "node:crypto"

import { RestoreCommand } from "@envoyos/protocol/AppRestore"

import { ProcessingSettings } from "./config/ProcessingSettings.ts"
import { providerConfig } from "./config/ProviderOverlay.ts"
import { serverConfig } from "./config/ServerConfig.ts"
import { TelemetrySettings } from "./config/TelemetrySettings.ts"
import { processing } from "./modules/processing/Command.ts"
import { sweep } from "./modules/retention/Retention.ts"
import { targets } from "./modules/retention/Targets.ts"
import { OperatorError } from "./modules/system/OperatorError.ts"
import { restore } from "./modules/system/Restore.ts"
import { passthrough } from "./platform/http/Failure.ts"
import { telemetryCommands } from "./TelemetryOperator.ts"

const id = Argument.String("id").pipe(Argument.withSchema(uuid))
const run = Argument.String("id").pipe(Argument.withSchema(RunId))
const device = Argument.String("id").pipe(Argument.withSchema(DeviceId))
const agentRun = Argument.String("id").pipe(Argument.withSchema(AgentRunId))

const key = Flag.String("key").pipe(Flag.withSchema(uuid))

const owned = Layer.mergeAll(Database.layer, Credentials.optionalLayer)

// Commands see only the database and credentials, so the command types need not name the SQL client services.
const services: Layer.Layer<Database | Credentials, Layer.Error<typeof owned>, Layer.Services<typeof owned>> = owned

const print = <A, E, R>(work: Effect.Effect<A, E, R>, format?: (value: A) => string) =>
  work.pipe(
    Effect.provide(services),
    Effect.mapError((error) => {
      if (
        error instanceof JobError || error instanceof EventError || error instanceof ScheduleError ||
        error instanceof AIError || error instanceof IntegrationError || error instanceof Webhooks.WebhookError ||
        error instanceof ReleaseError
      ) return new OperatorError({ reason: "Refused", code: error.reason })

      if (error instanceof Conflict) return new OperatorError({ reason: "Refused", code: error._tag })

      const declared = passthrough(error)
      if (declared) return new OperatorError({ reason: "Refused", code: declared._tag })

      return new OperatorError({ reason: "Failed" })
    }),
    Effect.flatMap((value) => Console.log(format ? format(value) : JSON.stringify(value)))
  )

const asOwner = <A, E, R>(
  work: (actor: OwnerId, apps: ReadonlyArray<string>) => Effect.Effect<A, E, R>,
  format?: (value: A) => string
) =>
  print(
    Effect.gen(function*() {
      const db = yield* Database
      const [actor] = yield* db.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))

      if (!actor) return yield* new Missing()

      const config = yield* serverConfig

      return yield* work(actor.id, config.apps.map((app) => app.id))
    }),
    format
  )

// Each command step runs in its own transaction, so a command can commit before remote work and continue in another.
const ownerTransact = (actor: OwnerId, apps: ReadonlyArray<string>) => <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    withTransaction(work).pipe(
      Effect.provideService(CurrentActor, { id: actor, kind: "owner", fresh: true }),
      Effect.provideService(RequestContext, { apps, now, origin: "local", traceId: randomUUID() })
    ))

const asOwnerTransaction = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  asOwner((actor, apps) => ownerTransact(actor, apps)(work))

const runs = Command.make("runs").pipe(Command.withSubcommands([
  Command.make("list", {}, () => print(Runs.list())),
  Command.make("inspect", { id: run }, ({ id }) => print(Runs.inspect(id))),
  Command.make("cancel", { id: run }, ({ id }) => asOwner((actor) => Runs.cancel(id, actor))),
  Command.make("retry", { id: run, key }, ({ id, key }) => asOwner(() => Runs.retry(id, key))),
  Command.make(
    "signal",
    { id: run, generation: Flag.Int("generation") },
    ({ id, generation }) => asOwner((actor) => Approvals.signal(id, actor, generation, "continue"))
  )
]))

const retention = Command.make("retention").pipe(Command.withSubcommands([
  Command.make(
    "run",
    { dryRun: Flag.Boolean("dry-run").pipe(Flag.withDefault(false)) },
    ({ dryRun }) =>
      print(
        sweep(targets, { dryRun }).pipe(Effect.provide(StorageProvider.layer))
      )
  )
]))

const schedules = Command.make("schedules").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((actor) => Schedules.list(actor))),
  Command.make("history", { id }, ({ id }) => asOwner((actor) => Schedules.history(actor, id))),
  ...(["pause", "resume", "delete"] as const).map((action) =>
    Command.make(
      action,
      { id, revision: Flag.Int("revision") },
      ({ id, revision }) => asOwner((actor) => Schedules.change(actor, id, revision, action))
    )
  ),
  Command.make(
    "trigger",
    { id, key },
    ({ id, key }) => asOwner((actor, apps) => Schedules.trigger(actor, id, key, Runs.submitScheduled, apps))
  )
]))

const machines = Command.make("machines").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwnerTransaction(Machines.list())),
  Command.make("inspect", { id: device }, ({ id }) => asOwnerTransaction(Machines.list(id))),
  Command.make(
    "configure",
    { id: device, capacity: Flag.Int("capacity") },
    ({ id, capacity }) => asOwnerTransaction(Machines.configure(id, ["image.checksum"], capacity))
  ),
  ...(["drain", "resume"] as const).map((action) =>
    Command.make(action, { id: device }, ({ id }) => asOwnerTransaction(Machines.drain(id, action === "drain")))
  ),
  Command.make("revoke", { id: device }, ({ id }) => asOwnerTransaction(Machines.revoke(id)))
]))

const approvals = Command.make("approvals").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((actor) => Approvals.list(actor))),
  ...(["approve", "reject"] as const).map((action) =>
    Command.make(
      action,
      { id, digest: Flag.String("digest") },
      ({ id, digest }) => asOwner((actor) => Approvals.decide(id, actor, digest, action))
    )
  )
]))

const subscriber = Argument.String("subscriber")

const reason = Flag.String("reason")

const events = Command.make("events").pipe(Command.withSubcommands([
  Command.make(
    "list",
    {
      app: Flag.String("app").pipe(Flag.optional),
      name: Flag.String("name").pipe(Flag.optional),
      before: Flag.String("before").pipe(Flag.withSchema(uuid), Flag.optional)
    },
    ({ app, name, before }) =>
      asOwner(() =>
        History.list({
          ...Option.isSome(app) && { app: app.value },
          ...Option.isSome(name) && { name: name.value },
          ...Option.isSome(before) && { before: before.value }
        })
      )
  ),
  Command.make("catalogue", {}, () => Console.log(JSON.stringify(catalogue))),
  Command.make(
    "inspect",
    { id },
    ({ id }) =>
      asOwner(() =>
        Effect.all({
          event: History.inspect(id),
          deliveries: History.deliveryHistory(id),
          attempts: History.history(id),
          audit: History.decisions(id)
        })
      )
  ),
  Command.make("failures", {}, () => asOwner(() => History.deliveryHistory())),
  Command.make("subscribers", {}, () => asOwner(() => History.policies())),
  Command.make("audit", {}, () => asOwner(() => History.decisions())),
  Command.make(
    "replay",
    {
      id,
      preview: Flag.Boolean("preview").pipe(Flag.withDefault(false)),
      reason: reason.pipe(Flag.optional),
      action: Flag.Literals("action", ["retry", "rebuild", "confirmed", "absent"]).pipe(
        Flag.withDefault("retry" as const)
      ),
      target: Flag.String("subscriber").pipe(Flag.optional)
    },
    ({ id, preview, reason, action, target }) =>
      asOwner((actor) =>
        Replay.recover(id, actor, {
          preview,
          reason: Option.getOrElse(reason, () => preview ? "Preview" : ""),
          action,
          ...Option.isSome(target) && { subscriber: target.value }
        })
      )
  ),
  ...(["pause", "resume", "drain"] as const).map((command) =>
    Command.make(
      command,
      { subscriber, reason, capacity: Flag.Int("capacity").pipe(Flag.optional) },
      ({ subscriber, reason, capacity }) =>
        asOwner((actor) =>
          Replay.configure(subscriber, actor, {
            mode: command === "pause" ? "paused" : command === "resume" ? "active" : "draining",
            reason,
            ...Option.isSome(capacity) && { capacity: capacity.value }
          })
        )
    )
  )
]))

const withPrincipal = <A, E, R>(work: (principal: Principal) => Effect.Effect<A, E, R>) =>
  asOwner((owner, apps) => work({ owner, apps, fresh: true, trace: randomUUID() }))

const integrations = Command.make("integrations").pipe(Command.withSubcommands([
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

const connections = Command.make("connections").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((owner) => listConnections(owner))),
  Command.make("inspect", { id }, ({ id }) => asOwner((owner) => listConnections(owner, id))),
  Command.make("test", { id }, ({ id }) => withPrincipal((actor) => Health.test(actor, id))),
  Command.make("disconnect", { id }, ({ id }) => withPrincipal((actor) => disconnectConnection(actor, id)))
]))

const bindings = Command.make("bindings").pipe(Command.withSubcommands([
  Command.make("list", {}, () => withPrincipal((actor) => Bindings.list(actor))),
  Command.make(
    "revoke",
    { id: Argument.String("id").pipe(Argument.withSchema(BindingId)), revision: Flag.Int("revision") },
    ({ id, revision }) => withPrincipal((actor) => Bindings.revoke(actor, id, revision))
  )
]))

const webhooks = Command.make("webhooks").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwnerTransaction(Webhooks.list())),
  Command.make("deliveries", { id }, ({ id }) => asOwnerTransaction(Webhooks.history(id))),
  Command.make(
    "replay",
    { id, action: Flag.Literals("action", ["retry", "confirmed", "absent"]) },
    ({ id, action }) => asOwnerTransaction(Webhooks.replay(id, action))
  )
]))

const notifications = Command.make("notifications").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((owner) => Inbox.list(owner))),
  Command.make("unread", {}, () => asOwner((id) => Inbox.unread(id))),
  Command.make("test", {}, () => asOwner(Inbox.test)),
  Command.make("channels", {}, () => asOwner(Channels.list))
]))

const syncs = Command.make("syncs").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((owner) => Sync.list(owner))),
  ...(["pause", "refresh"] as const).map((action) =>
    Command.make(action, { id }, ({ id }) => withPrincipal((actor) => Sync.change(actor, id, action)))
  )
]))

const ai = Command.make("ai").pipe(Command.withSubcommands([
  Command.make("providers", {}, () => Console.log(JSON.stringify(Profiles.providers.literals))),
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

const agents = Command.make("agents").pipe(Command.withSubcommands([
  Command.make("list", {}, () => withPrincipal((actor) => Agents.list(actor))),
  Command.make("runs", {}, () => withPrincipal((actor) => Agents.history(actor))),
  Command.make("inspect", { id: agentRun }, ({ id }) => withPrincipal((actor) => Agents.inspect(actor, id))),
  Command.make("cancel", { id: agentRun }, ({ id }) => withPrincipal((actor) => Agents.cancel(actor, id))),
  Command.make("stop", {}, () => withPrincipal((actor) => Agents.stop(actor, true))),
  Command.make("resume", {}, () => withPrincipal((actor) => Agents.stop(actor, false)))
]))

const mcp = Command.make("mcp").pipe(Command.withSubcommands([
  Command.make("clients", {}, () => asOwner(Mcp.list)),
  Command.make("grants", {}, () => asOwner((owner) => Mcp.grants(owner))),
  Command.make("tools", { id }, ({ id }) => asOwner((owner, apps) => Mcp.tools(owner, apps, id))),
  Command.make("sessions", {}, () => asOwner(Mcp.sessions)),
  Command.make("history", {}, () => asOwner(Mcp.history))
]))

const skills = Command.make("skills").pipe(Command.withSubcommands([
  Command.make("list", {}, () => withPrincipal((actor) => Library.list(actor).pipe(Effect.map((rows) =>
    rows.map(
      ({ kind, name, revision, enabled }) => ({ kind, name, revision, enabled })
    )
  ))))
]))

const memory = Command.make("memory").pipe(Command.withSubcommands([
  Command.make("list", {}, () => withPrincipal(Memory.inventory))
]))

Command.make("operator").pipe(
  Command.withSubcommands([
    Command.make("applications", {}, () => Effect.gen(function*() {
      const stdio = yield* Stdio.Stdio
      const text = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
      if (text.length > 160000) return yield* new OperatorError({ reason: "TooLarge" })
      const request = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(text).pipe(
        Effect.mapError(() => new OperatorError({ reason: "Invalid" }))
      )
      if (Schema.is(RestoreCommand)(request)) {
        return yield* asOwner((actor, apps) =>
          restore(ownerTransact(actor, apps), request).pipe(Effect.provide(StorageProvider.layer))
        )
      }
      if (Schema.is(HostAlert)(request)) {
        return yield* asOwnerTransaction(Effect.gen(function*() {
          const tx = yield* CurrentTransaction
          const actor = yield* CurrentActor

          if (actor?.kind !== "owner") return yield* new Missing()
          return yield* Inbox.send(tx, actor.id, {
            app: "system",
            platform: true,
            category: "infrastructure",
            urgency: request.resolved ? "normal" : "high",
            title: request.resolved ? "Host incident resolved" : "Host needs attention",
            summary: request.summary,
            dedupe: "host:" + request.key + ":" + request.started + ":" + Number(request.resolved)
          })
        }))
      }
      const config = yield* serverConfig
      const search = yield* SearchConfig
      const removal = (...args: Parameters<typeof pendingRemoval>) =>
        pendingRemoval(...args).pipe(Effect.provideService(SearchConfig, search))
      yield* asOwnerTransaction(
        deployApplication(config.domain + config.suffix, request, removal, retireStorage, Runs.pendingWork)
      )
    })),
    ...telemetryCommands(asOwner),
    processing(withPrincipal),
    Command.make("jobs").pipe(
      Command.withSubcommands([Command.make("list", {}, () => Console.log(JSON.stringify(jobs)))])
    ),
    runs,
    retention,
    schedules,
    machines,
    events,
    approvals,
    integrations,
    connections,
    bindings,
    webhooks,
    notifications,
    syncs,
    ai,
    agents,
    skills,
    memory,
    mcp
  ]),
  Command.run({ version: platformVersion }),
  Effect.provide([AIConfig.layer, IntegrationsConfig.layer, SearchConfig.layer, TelemetryConfig.layer]),
  Effect.provide([
    NodeServices.layer,
    OutboundHttp.layer,
    Layer.merge(TelemetrySettings.layer, ProcessingSettings.layer).pipe(Layer.provideMerge(providerConfig))
  ]),
  NodeRuntime.runMain
)
