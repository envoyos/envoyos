#!/usr/bin/env node
/**
 * EnvoyOS terminal and installation commands.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpClient, NodeRuntime, NodeServices } from "@effect/platform-node"
import { hostCommands, operator } from "@envoyos/host/Main"
import { platformVersion } from "@envoyos/protocol/Version"
import { worker } from "@envoyos/worker/Command"
import { Clock, Config, ConfigProvider, Console, Effect, Layer, Option } from "effect"
import { Command, Flag, GlobalFlag } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { homedir } from "node:os"
import { join } from "node:path"
import process from "node:process"

import { appCommands, remoteCommands } from "./Commands.ts"
import { CliPrecondition, describeFailure } from "./Failure.ts"
import { wallpaper } from "./wallpaper/Command.ts"
import { workspaceCommands } from "./Workspace.ts"

declare const __CLI_VERSION__: string
declare const __INSTALL_SCRIPT__: string

const version = typeof __CLI_VERSION__ === "string" ? __CLI_VERSION__ : platformVersion
const upgrade = Command.make("upgrade", {}, () => Effect.gen(function*() {
  if (typeof __INSTALL_SCRIPT__ !== "string" || !__INSTALL_SCRIPT__) {
    return yield* new CliPrecondition({
      message: "This development build does not upgrade itself.",
      next: "Pull and rebuild your source checkout."
    })
  }

  // Previews are not marked as the latest GitHub release, so the stable download link cannot serve them.
  if (version.includes("-")) {
    return yield* new CliPrecondition({
      message: "Preview builds do not upgrade in place.",
      next: "Verify and install the next versioned download from GitHub Releases."
    })
  }

  if (process.execPath !== join(homedir(), ".local/bin/envoyos")) {
    return yield* new CliPrecondition({
      message: "This binary was not installed with the curl installer.",
      next: "Run brew upgrade envoyos, or replace this binary from a verified GitHub release."
    })
  }

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(
    ChildProcess.make("sh", ["-c", __INSTALL_SCRIPT__, "upgrade", version], {
      stdout: "inherit",
      stderr: "inherit"
    })
  )
  if (code !== 0) {
    return yield* new CliPrecondition({
      message: "The CLI upgrade failed.",
      next: "Check the installer output above and run envoyos upgrade again."
    })
  }
})).pipe(Command.withDescription("Upgrade the curl installation to the latest stable CLI."))

// The installed server owns the operator grammar, including all flags after the command.
const args = process.argv.slice(2)
const commands = [
  ...hostCommands,
  Command.make("apps").pipe(
    Command.withDescription("Inspect applications on the remote installation."),
    Command.withSubcommands(appCommands)
  ),
  ...remoteCommands,
  Command.make("operator", {}, () => operator(args.slice(1))).pipe(
    Command.withDescription("Run a privileged command inside the local server. Use operator --help for its commands.")
  ),
  wallpaper,
  worker.pipe(Command.withDescription("Pair this machine as a worker, show its status or run its workloads.")),
  upgrade,
  ...workspaceCommands
] as const
const debug = GlobalFlag.Setting("debug")({
  flag: Flag.Boolean("debug").pipe(
    Flag.withDefault(false),
    Flag.withDescription("Show the full cause and stack when a command fails.")
  )
})
const cli = Command.withGlobalFlags(
  Command.make("envoyos").pipe(
    Command.withDescription("Manage this host or connect to an EnvoyOS workspace."),
    Command.withSubcommands(commands)
  ),
  [debug]
)

const environment = ConfigProvider.layer(ConfigProvider.fromEnv())

// Release tests set ENVOYOS_TEST_NOW so a scheduled update window cannot close while a child CLI starts. The clock
// runs forward in real time from that instant, and sleeping still uses real time.
const clock = Layer.effect(
  Clock.Clock,
  Effect.gen(function*() {
    const real = yield* Clock.Clock
    const pinned = yield* Config.option(Config.Date("ENVOYOS_TEST_NOW"))
    if (Option.isNone(pinned)) return real

    const offset = pinned.value.getTime() - real.currentTimeMillisUnsafe()
    const millis = () => real.currentTimeMillisUnsafe() + offset
    const nanos = () => BigInt(millis()) * BigInt(1_000_000)

    return {
      currentTimeMillisUnsafe: millis,
      currentTimeMillis: Effect.sync(millis),
      currentTimeNanosUnsafe: nanos,
      currentTimeNanos: Effect.sync(nanos),
      monotonicTimeNanosUnsafe: () => real.monotonicTimeNanosUnsafe(),
      monotonicTimeNanos: real.monotonicTimeNanos,
      sleep: (duration) => real.sleep(duration)
    }
  })
).pipe(Layer.provide(environment))

// The renderer runs outside every handler, so it reads --debug from the raw arguments.
const verbose = args.includes("--debug")

Command.runWith(cli, { version })(args[0] === "operator" ? ["operator"] : args).pipe(
  Effect.provide([NodeServices.layer, NodeHttpClient.layerNodeHttp, environment, clock]),
  Effect.tapCause((cause) => {
    const text = describeFailure(cause, verbose)

    return text ? Console.error(text) : Effect.void
  }),
  NodeRuntime.runMain({ disableErrorReporting: true })
)
