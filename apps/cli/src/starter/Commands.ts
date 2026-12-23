/**
 * Independent author commands. Neither generation nor a dry run contacts a platform installation.
 * @stability unstable
 * @since 0.0.1
 */
import { applicationCommands, staticFiles } from "@envoyos/host/Main"
import { applicationId } from "@envoyos/sdk/Identifiers"
import { Manifest } from "@envoyos/sdk/Manifest"
import { Config, Console, Effect, FileSystem, Option, Path, Predicate, Redacted, Schema } from "effect"
import { Argument, Command, Flag, Prompt } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { CliPrecondition, CliUsage } from "../Failure.ts"
import { contract, generate } from "./Contract.ts"
import { type Example, provider } from "./Examples.ts"
import { project, starterManifest } from "./Project.ts"
import { ImageRegistry, publish, ReleaseFeed, schemaRange } from "./Release.ts"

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
  example: Option.Option<Example>
}) {
  const { app, headless, custom, system, interactive, preview } = options
  const example = Option.getOrUndefined(options.example)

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

  if (example && options.profile !== "background") {
    return yield* new CliUsage({ message: "Use --example with --profile background. Cross-app examples run jobs." })
  }
  if ((example === "uses" || example === "subscribes") && app === provider) {
    return yield* new CliUsage({
      message: "The " + example + " example calls the " + provider + " app. Choose another application ID."
    })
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
  // The uses example calls the contract a `notes` app built from `--example provides` offers, generated the way
  // `envoyos app contract` generates it from a release.
  const generated = example === "uses"
    ? (yield* generate(starterManifest(provider, "Notes", "headless", "background", "provides"))).source
    : undefined
  const files = Object.entries(project(app, name, mode, options.profile, example, generated))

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
  yield* Console.log(
    `Created ${app} (${options.profile}, ${mode}${
      example ? ", " + example + " example" : ""
    }).\n  cd ${app}\n  pnpm install\n  pnpm dev`
  )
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

// The decode issue names the failing key, for example `at ["tools"]`, which the developer needs to fix it.
const issue = (error: unknown) =>
  Predicate.isTagged(error, "SchemaError") && "message" in error ? "\n" + String(error.message) : ""

const build = Effect.fn("Starter.build")(function*(release: boolean) {
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const pkg = yield* fs.readFileString("package.json").pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(metadata)),
    Effect.mapError((error) =>
      new CliPrecondition({
        message: "This directory is not an EnvoyOS application." + issue(error),
        next: "Run this command in an application with build and check scripts in package.json."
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
    Effect.mapError((error) =>
      new CliPrecondition({
        message: "dist/app.js does not export a valid application." + issue(error),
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
  if (manifest.profile !== "static" && !manifest.database) {
    return yield* new CliPrecondition({
      message: "The application has no database reservations or issuer requirements.",
      next: "Declare them in app.ts."
    })
  }
  if (manifest.profile !== "static" && !pkg.dependencies["@envoyos/runtime"]) {
    return yield* new CliPrecondition({
      message: "A server application needs @envoyos/runtime.",
      next: "Add @envoyos/runtime to dependencies in package.json."
    })
  }
  // MCP tools moved from `mcp.tools` to operations provided to the `mcp` audience. A manifest decoded leniently
  // drops the old key without a word, so say so when MCP content ships with no tools.
  if (manifest.mcp && !manifest.provides?.some((operation) => operation.audiences.includes("mcp"))) {
    yield* Console.error(
      "Warning: the application declares MCP content but provides no operations to the mcp audience. " +
        "MCP tools are now operations in provides with the mcp audience."
    )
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

  return { manifest, files }
})

const report = (dryRun: boolean) => ({ manifest, files }: Effect.Success<ReturnType<typeof build>>) =>
  Console.log(JSON.stringify({ dryRun, manifest, files }, null, 2))

// A key file suits a workstation. CI passes the key through the ENVOYOS_RELEASE_KEY secret instead, so it never
// touches the runner's disk.
const releaseKey = Effect.fnUntraced(function*(file: Option.Option<string>) {
  if (Option.isSome(file)) {
    const fs = yield* FileSystem.FileSystem

    return yield* fs.readFileString(file.value).pipe(
      Effect.map(Redacted.make),
      Effect.mapError(() => new CliUsage({ message: "Cannot read the publisher key file " + file.value + "." }))
    )
  }

  const configured = yield* Config.option(Config.Redacted("ENVOYOS_RELEASE_KEY")).pipe(
    Effect.mapError(() => new CliUsage({ message: "ENVOYOS_RELEASE_KEY is malformed." }))
  )
  if (Option.isNone(configured)) {
    return yield* new CliUsage({ message: "Supply the publisher key with --key or ENVOYOS_RELEASE_KEY." })
  }

  return configured.value
})

/**
 * The `app` command group that builds, releases and dry-runs an independent application.
 * @internal
 */
export const author = Command.make("app").pipe(
  Command.withDescription("Build or verify an independent application in the current directory."),
  Command.withSubcommands([
    ...applicationCommands,
    Command.make(
      "contract",
      {
        app: Argument.String("app").pipe(Argument.withDescription("Manifest ID of the provider app.")),
        from: Flag.String("from").pipe(
          Flag.withDescription(
            "The provider's signed release.json, as a path or HTTPS URL, or its built manifest.json."
          )
        ),
        out: Flag.String("out").pipe(
          Flag.withDefault(""),
          Flag.withDescription("File to write. Defaults to src/contracts/<app>.gen.ts.")
        ),
        check: Flag.Boolean("check").pipe(
          Flag.withDefault(false),
          Flag.withDescription("Fail if the file is missing or differs, without writing it.")
        )
      },
      ({ out, ...options }) => contract({ ...options, out: out || "src/contracts/" + options.app + ".gen.ts" })
    ).pipe(
      Command.withDescription("Generate typed schemas and a client contract for another app's provided operations.")
    ),
    Command.make("build", {}, () => build(false).pipe(Effect.flatMap(report(false)))).pipe(
      Command.withDescription("Compile and validate app outputs.")
    ),
    Command.make(
      "release",
      {
        dryRun: Flag.Boolean("dry-run").pipe(
          Flag.withDefault(false),
          Flag.withDescription("Check the release inputs without pushing or publishing.")
        ),
        image: Flag.String("image").pipe(
          Flag.withDefault(""),
          Flag.withDescription("Image repository without a tag, such as ghcr.io/owner/app.")
        ),
        repository: Flag.String("repository").pipe(
          Flag.withDefault(""),
          Flag.withDescription("GitHub repository owner/name that hosts read updates from.")
        ),
        key: Flag.String("key").pipe(
          Flag.optional,
          Flag.withDescription("Publisher key file from envoyos app keygen. Defaults to ENVOYOS_RELEASE_KEY.")
        ),
        minimum: Flag.Int("minimum").pipe(
          Flag.optional,
          Flag.withDescription("Oldest database schema version this release runs on. Defaults to the newest.")
        ),
        maximum: Flag.Int("maximum").pipe(
          Flag.optional,
          Flag.withDescription(
            "Newest database schema version. Defaults to the migration count in dist/server/Migrations.js."
          )
        ),
        platform: Flag.String("platform").pipe(
          Flag.withDefault(""),
          Flag.withDescription("Oldest EnvoyOS version this release supports.")
        ),
        through: Flag.String("through").pipe(
          Flag.withDefault(""),
          Flag.withDescription("Newest EnvoyOS version this release supports.")
        ),
        notes: Flag.String("notes").pipe(
          Flag.withDefault(""),
          Flag.withDescription("Release notes shown to the owner before an update.")
        ),
        imagePlatform: Flag.String("image-platform").pipe(
          Flag.withDefault("linux/amd64"),
          Flag.withDescription("Docker platform of the host, such as linux/arm64.")
        )
      },
      Effect.fnUntraced(function*({ dryRun, key, minimum, maximum, ...options }) {
        if (dryRun) {
          const built = yield* build(true)
          const schema = yield* schemaRange(built.manifest, { minimum, maximum }, ".")

          return yield* Console.log(JSON.stringify({ dryRun, ...built, schema }, null, 2))
        }

        if (!options.image || !options.repository) {
          return yield* new CliUsage({
            message: "Supply --image, such as ghcr.io/owner/app, and --repository owner/name."
          })
        }

        const pem = yield* releaseKey(key)
        const { manifest } = yield* build(true)
        const schema = yield* schemaRange(manifest, { minimum, maximum }, ".")

        yield* publish(manifest, { ...options, ...schema, key: pem, directory: "dist" }).pipe(
          Effect.provide([ImageRegistry.layer, ReleaseFeed.layer])
        )
      })
    ).pipe(
      Command.withDescription(
        "Push the image, pin its digest, sign the release and publish it to GitHub. --dry-run only checks inputs."
      )
    )
  ])
)
