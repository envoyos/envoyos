#!/usr/bin/env node
/**
 * Workspace CLI entry point. All commands share the Node runtime and environment configuration.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { database } from "@envoyos/database/migrations/Command"
import { storage } from "@envoyos/storage/maintenance/Command"
import { ConfigProvider, Effect } from "effect"
import { Command } from "effect/cli"

import { timings } from "./ci/Timings.ts"
import { rehearsal } from "./database/upgrade/Rehearsal.ts"
import { dev } from "./dev/Command.ts"
import { buildFixtures } from "./fixtures/Build.ts"
import { bootstrap } from "./identity/Bootstrap.ts"
import { circular } from "./Imports.ts"
import { release } from "./release/Command.ts"

const fixtures = Command.make("build-fixtures", {}, () => buildFixtures)

Command.make("workspace").pipe(
  Command.withDescription("Personal OS workspace commands"),
  Command.withSubcommands([storage, bootstrap, circular, timings, dev, fixtures, release, database, rehearsal]),
  Command.run({ version: "0.0.1" }),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
