#!/usr/bin/env node
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Effect } from "effect"
import { Command } from "effect/cli"

Command.make("envoyos").pipe(
  Command.withDescription("EnvoyOS workspace commands"),
  Command.run({ version: "0.0.1" }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain
)
