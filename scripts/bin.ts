#!/usr/bin/env node
/**
 * Workspace CLI entry point. All commands share the Node runtime and environment configuration.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { database } from "@envoyos/database/migrations/Command"
import * as OutboundHttp from "@envoyos/integrations/OutboundHttp"
import { platformVersion } from "@envoyos/protocol/Version"
import { storage } from "@envoyos/storage/maintenance/Command"
import { Cause, ConfigProvider, Console, Effect, Option, Predicate } from "effect"
import { CliError, Command } from "effect/cli"

import { manifestSchemaCommand } from "./api/ManifestSchema.ts"
import { api } from "./api/Report.ts"
import { check } from "./ci/Check.ts"
import { conventions } from "./ci/Conventions.ts"
import { timings } from "./ci/Timings.ts"
import { baseline } from "./database/Baseline.ts"
import { dev } from "./dev/Command.ts"
import { buildFixtures } from "./fixtures/Build.ts"
import { bootstrap } from "./identity/Bootstrap.ts"
import { circular } from "./Imports.ts"
import { topology } from "./topology/Command.ts"
import { kitSources } from "./web/KitSources.ts"

const fixtures = Command.make("build-fixtures", {}, () => buildFixtures)

// A tagged failure carries a sentence written for the person at the terminal, so print only that. effect/cli has
// already reported its own parse errors. Defects and untagged failures keep the full cause.
const report = (cause: Cause.Cause<unknown>) => {
  if (Cause.hasInterruptsOnly(cause)) return Effect.void

  const error = Cause.findErrorOption(cause)
  if (Option.isNone(error)) return Console.error(Cause.pretty(cause))
  if (CliError.isCliError(error.value)) return Effect.void

  const failure = error.value
  const tagged = Predicate.hasProperty(failure, "_tag") && Predicate.isString(failure._tag) &&
    Predicate.hasProperty(failure, "message") && Predicate.isString(failure.message)

  return Console.error(tagged ? failure.message : Cause.pretty(cause))
}

Command.make("workspace").pipe(
  Command.withDescription("EnvoyOS workspace commands"),
  Command.withSubcommands([
    storage,
    bootstrap,
    check,
    api,
    circular,
    kitSources,
    manifestSchemaCommand,
    conventions,
    timings,
    dev,
    fixtures,
    database,
    baseline,
    topology
  ]),
  Command.run({ version: platformVersion }),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv()), OutboundHttp.layer]),
  Effect.tapCause(report),
  NodeRuntime.runMain({ disableErrorReporting: true })
)
