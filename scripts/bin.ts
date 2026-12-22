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
import { ConfigProvider, Effect } from "effect"
import { Command } from "effect/cli"

import { check } from "./ci/Check.ts"
import { conventions } from "./ci/Conventions.ts"
import { timings } from "./ci/Timings.ts"
import { rehearsal } from "./database/upgrade/Rehearsal.ts"
import { dev } from "./dev/Command.ts"
import { buildFixtures } from "./fixtures/Build.ts"
import { bootstrap } from "./identity/Bootstrap.ts"
import { circular } from "./Imports.ts"
import { topology } from "./topology/Command.ts"
import { kitSources } from "./web/KitSources.ts"

const fixtures = Command.make("build-fixtures", {}, () => buildFixtures)

Command.make("workspace").pipe(
  Command.withDescription("EnvoyOS workspace commands"),
  Command.withSubcommands([
    storage,
    bootstrap,
    check,
    circular,
    kitSources,
    conventions,
    timings,
    dev,
    fixtures,
    database,
    rehearsal,
    topology
  ]),
  Command.run({ version: platformVersion }),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv()), OutboundHttp.layer]),
  NodeRuntime.runMain
)
