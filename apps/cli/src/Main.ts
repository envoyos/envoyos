#!/usr/bin/env node
/**
 * EnvoyOS terminal and installation commands.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpClient, NodeRuntime, NodeServices } from "@effect/platform-node"
import { platformVersion } from "@envoyos/protocol/Version"
import { hostCommands, operator } from "@envoyos/scripts/host"
import { worker } from "@envoyos/worker/Command"
import { ConfigProvider, Effect } from "effect"
import { Command } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { homedir } from "node:os"
import { join } from "node:path"
import process from "node:process"

import { appCommands, remoteCommands } from "./Commands.ts"
import { wallpaper } from "./wallpaper/Command.ts"
import { workspaceCommands } from "./Workspace.ts"

declare const __CLI_VERSION__: string
declare const __INSTALL_SCRIPT__: string

const version = typeof __CLI_VERSION__ === "string" ? __CLI_VERSION__ : platformVersion
const upgrade = Command.make("upgrade", {}, () => Effect.gen(function*() {
  if (typeof __INSTALL_SCRIPT__ !== "string" || !__INSTALL_SCRIPT__) {
    return yield* Effect.fail("Use your source checkout to update this development build.")
  }

  // Previews are not marked as the latest GitHub release, so the stable download link cannot serve them.
  if (version.includes("-")) {
    return yield* Effect.fail(
      "Preview builds do not upgrade in place. Verify and install the next versioned download from GitHub Releases. See docs/operations/publishing.md#verify-the-first-download."
    )
  }

  if (process.execPath !== join(homedir(), ".local/bin/envoyos")) {
    return yield* Effect.fail("Use brew upgrade envoyos or replace this binary from a verified GitHub release.")
  }

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(
    ChildProcess.make("sh", ["-c", __INSTALL_SCRIPT__, "upgrade", version], {
      stdout: "inherit",
      stderr: "inherit"
    })
  )
  if (code !== 0) return yield* Effect.fail("CLI upgrade failed.")
})).pipe(Command.withDescription("Upgrade the curl installation to the latest stable CLI."))

// The installed server owns the operator grammar, including all flags after the command.
const args = process.argv.slice(2)
const commands = [
  ...hostCommands,
  Command.make("apps").pipe(Command.withSubcommands(appCommands)),
  ...remoteCommands,
  Command.make("operator", {}, () => operator(args.slice(1))).pipe(
    Command.withDescription("Run a privileged command inside the local server. Use operator --help for its commands.")
  ),
  wallpaper,
  worker,
  upgrade,
  ...workspaceCommands
] as const
const cli = Command.make("envoyos").pipe(
  Command.withDescription("Manage this host or connect to an EnvoyOS workspace."),
  Command.withSubcommands(commands)
)

Command.runWith(cli, { version })(args[0] === "operator" ? ["operator"] : args).pipe(
  Effect.provide([NodeServices.layer, NodeHttpClient.layerNodeHttp, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
