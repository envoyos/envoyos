/**
 * Independent author commands. Neither generation nor a dry run contacts a platform installation.
 * @stability unstable
 * @since 0.0.1
 */
import { applicationCommands, staticFiles } from "@envoyos/host/Main"
import { applicationId } from "@envoyos/sdk/Identifiers"
import { Manifest } from "@envoyos/sdk/Manifest"
import { Console, Effect, FileSystem, Path, Schema } from "effect"
import { Command, Flag, Prompt } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { CliPrecondition, CliUsage } from "../Failure.ts"
import { project } from "./Project.ts"

/**
 * Generates a new application directory from the starter, prompting for the name and interface when interactive.
 * @internal
 */
export const create = Effect.fn("Starter.create")(function*(options: {
  profile: "data" | "static" | "background"
  app: string
  name: string
  interactive: boolean
  lockfile: boolean
  headless: boolean
  custom: boolean
  system: boolean
  preview: boolean
}) {
  const { app, headless, custom, system, interactive, preview } = options

  if (
    !Schema.is(applicationId)(app) || app.length > 59 || app.startsWith("pg-") ||
    ["alpha", "beta", "uikit", "favicon"].includes(app)
  ) {
    return yield* new CliUsage({
      message: "Use an unreserved application ID of 1–59 lowercase letters, digits or hyphens, starting with a letter."
    })
  }

  if ([custom, headless, system].filter(Boolean).length > 1) {
    return yield* new CliUsage({ message: "Choose one of --system, --custom or --headless." })
  }

  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  if (yield* fs.exists(app)) return yield* new CliUsage({ message: "Destination already exists: " + app })

  const label = options.name ||
    app.replace(/(^|-)([a-z])/g, (_, prefix, letter) => (prefix ? " " : "") + letter.toUpperCase())
  const name = interactive ? yield* Prompt.String({ message: "Application name", default: label }) : label
  if (!Schema.is(Manifest.fields.name)(name) || /\p{Cc}/u.test(name)) {
    return yield* new CliUsage({ message: "Choose a single-line application name of 1–128 characters." })
  }

  const mode = headless ? "headless" : custom ? "custom" : interactive && !system
    ? yield* Prompt.Select({
      message: "Application interface",
      choices: [
        { title: "System UI", value: "system" },
        { title: "Custom React UI", value: "custom" },
        { title: "Headless API", value: "headless" }
      ]
    })
    : "system"
  if (mode === "headless" && options.profile === "static") {
    return yield* new CliUsage({ message: "Static tools require a browser interface." })
  }
  const files = Object.entries(project(app, name, mode, options.profile))

  if (preview || interactive) yield* Console.log(files.map(([file]) => path.join(app, file)).join("\n"))
  if (preview || (interactive && !(yield* Prompt.Confirm({ message: "Create these files?", initial: true })))) return

  yield* fs.makeDirectory(app)
  for (const [file, contents] of files) {
    const target = path.join(app, file)
    yield* fs.makeDirectory(path.dirname(target), { recursive: true })
    yield* fs.writeFileString(target, contents, { flag: "wx" })
  }

  if (options.lockfile) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const code = yield* spawner.exitCode(ChildProcess.make("pnpm", ["install", "--lockfile-only", "--ignore-scripts"], {
      cwd: app,
      stdout: "inherit",
      stderr: "inherit"
    }))
    if (code !== 0) {
      return yield* new CliPrecondition({
        message: "Files created, but pnpm could not resolve the lockfile.",
        next: "Check registry access and run pnpm install inside " + app + "."
      })
    }
  }
  yield* Console.log(`Created ${app} (${options.profile}, ${mode}).\n  cd ${app}\n  pnpm install\n  pnpm dev`)
})

const metadata = Schema.fromJsonString(Schema.Struct({
  name: applicationId,
  version: Manifest.fields.version,
  dependencies: Schema.Struct({
    "@envoyos/sdk": Schema.NonEmptyString,
    "@envoyos/runtime": Schema.optionalKey(Schema.NonEmptyString)
  }),
  scripts: Schema.Struct({ build: Schema.NonEmptyString, check: Schema.NonEmptyString })
}))

const build = Effect.fn("Starter.build")(function*(release: boolean) {
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const pkg = yield* fs.readFileString("package.json").pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(metadata)),
    Effect.mapError(() =>
      new CliPrecondition({
        message: "This directory is not an EnvoyOS application.",
        next: "Run this command in an application with build and check scripts."
      })
    )
  )

  if (!(yield* fs.exists("pnpm-lock.yaml"))) {
    return yield* new CliPrecondition({
      message: "pnpm-lock.yaml is missing.",
      next: "Run pnpm install and commit pnpm-lock.yaml."
    })
  }

  for (const script of release ? ["check", "build"] : ["build"]) {
    const code = yield* spawner.exitCode(ChildProcess.make("pnpm", ["run", script], {
      stdout: "inherit",
      stderr: "inherit"
    }))
    if (code !== 0) {
      return yield* new CliPrecondition({
        message: "pnpm " + script + " failed.",
        next: "Fix the errors above and run the command again."
      })
    }
  }

  const manifest = yield* spawner.string(ChildProcess.make("node", [
    "--input-type=module",
    "-e",
    "import {application} from './dist/app.js'; console.log(JSON.stringify(application))"
  ], { stderr: "inherit" })).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Manifest), { onExcessProperty: "error" })),
    Effect.mapError(() =>
      new CliPrecondition({
        message: "dist/app.js does not export a valid application.",
        next: "Check the application declaration in app.ts."
      })
    )
  )

  if (!manifest.profile) {
    return yield* new CliPrecondition({
      message: "The application has no profile.",
      next: "Declare the profile in app.ts."
    })
  }
  if (manifest.profile === "static") yield* staticFiles("dist/web")
  if (manifest.profile !== "static" && (!manifest.database || !pkg.dependencies["@envoyos/runtime"])) {
    return yield* new CliPrecondition({
      message: "The application has no database reservations or issuer requirements.",
      next: "Declare them in app.ts."
    })
  }
  if (manifest.id !== pkg.name || manifest.version !== pkg.version) {
    return yield* new CliPrecondition({
      message: "The application ID and version do not match package.json.",
      next: "Make app.ts and package.json agree."
    })
  }

  const files = ["dist/app.js"]
  if (manifest.profile !== "static") files.push("dist/server/Main.js", "dist/server/Migrate.js")
  if (manifest.surfaces?.includes("web")) files.push("dist/web/index.html")
  if (release) files.push("Dockerfile", "pnpm-lock.yaml")

  for (const file of files) {
    const info = (yield* fs.exists(file)) ? yield* fs.stat(file) : undefined
    if (info?.type !== "File" || !info.size) {
      return yield* new CliPrecondition({
        message: "Missing application artifact: " + file,
        next: "Run envoyos app build and check its output."
      })
    }
  }

  yield* fs.writeFileString("dist/manifest.json", JSON.stringify(manifest) + "\n")
  files.push("dist/manifest.json")
  yield* Console.log(JSON.stringify({ dryRun: release, manifest, files }, null, 2))
})

/**
 * The `app` command group that builds, releases and dry-runs an independent application.
 * @internal
 */
export const author = Command.make("app").pipe(
  Command.withDescription("Build or verify an independent application in the current directory."),
  Command.withSubcommands([
    ...applicationCommands,
    Command.make("build", {}, () => build(false)).pipe(Command.withDescription("Compile and validate app outputs.")),
    Command.make(
      "release",
      { dryRun: Flag.Boolean("dry-run").pipe(Flag.withDefault(false)) },
      ({ dryRun }) =>
        Effect.gen(function*() {
          if (!dryRun) {
            return yield* new CliUsage({ message: "Only app release --dry-run is available. Nothing was published." })
          }

          return yield* build(true)
        })
    ).pipe(
      Command.withDescription("Check release inputs with --dry-run. This never publishes.")
    )
  ])
)
