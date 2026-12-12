#!/usr/bin/env node
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Effect } from "effect"
import { Command } from "effect/cli"
import { timings } from "./ci/Timings.ts"
import { dev } from "./dev/Command.ts"
import { circular } from "./Imports.ts"

Command.make("envoyos").pipe(
  Command.withDescription("EnvoyOS workspace commands"),
  Command.withSubcommands([circular, timings, dev]),
  Command.run({ version: "0.0.1" }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain
)
