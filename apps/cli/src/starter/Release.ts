/**
 * Publish a built application: push its image, pin the pushed digest, sign the release and attach it to the GitHub
 * release feed that hosts read for installs and updates.
 * @stability unstable
 * @since 0.0.1
 */
import { signRelease } from "@envoyos/host/Main"
import type { Manifest } from "@envoyos/sdk/Manifest"
import { Console, Context, Effect, FileSystem, Layer, Option, Path, Redacted, Schema } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { CliPrecondition, CliUnavailable, CliUsage } from "../Failure.ts"

// The host refuses a signed release file over this size (`apps/host/src/AppRelease.ts`).
const fileLimit = 150000

const imageDigest = Schema.String.check(Schema.isPattern(/^sha256:[a-f0-9]{64}$/))

const buildMetadata = Schema.fromJsonString(Schema.Struct({ "containerimage.digest": imageDigest }))

const migrationCount = Schema.fromJsonString(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)))

/**
 * The database schema range a release declares. A server app's newest schema version is the number of migration
 * steps exported as `steps` from its built `dist/server/Migrations.js`, so a release can never claim a range its
 * migrations do not have; `--maximum` must agree, or name the version itself when the app keeps its migrations
 * elsewhere. The oldest version defaults to the newest. A static app has no database and declares 1 to 1.
 * @internal
 */
export const schemaRange = Effect.fn("Release.schemaRange")(function*(
  manifest: Manifest,
  flags: { readonly minimum: Option.Option<number>; readonly maximum: Option.Option<number> },
  directory: string
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const counted = manifest.profile === "static" ? Option.some(1) : yield* spawner.string(
    ChildProcess.make("node", [
      "--input-type=module",
      "-e",
      "import {steps} from './dist/server/Migrations.js'; console.log(JSON.stringify(steps.length))"
    ], { cwd: directory, stderr: "ignore" })
  ).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(migrationCount)),
    Effect.option
  )

  if (Option.isNone(counted) && Option.isNone(flags.maximum)) {
    return yield* new CliPrecondition({
      message: "Cannot count the migrations in dist/server/Migrations.js.",
      next: "Export steps from server/Migrations.ts, or pass --maximum with the newest schema version."
    })
  }

  const maximum = Option.getOrElse(counted, () => Option.getOrThrow(flags.maximum))
  if (Option.isSome(flags.maximum) && flags.maximum.value !== maximum) {
    return yield* new CliUsage({
      message: "--maximum " + flags.maximum.value + " disagrees with the " + maximum +
        " migrations this release ships. Drop --maximum."
    })
  }

  const minimum = Option.getOrElse(flags.minimum, () => maximum)
  if (minimum < 1 || minimum > maximum) {
    return yield* new CliUsage({ message: "Choose --minimum from 1 to " + maximum + ", the newest schema version." })
  }

  return { minimum, maximum }
})

/**
 * Builds the application image and pushes it to a registry, returning the digest the registry stored.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ImageRegistry extends Context.Service<ImageRegistry, {
  readonly push: (input: {
    readonly repository: string
    readonly tag: string
    readonly platform: string
    readonly source: string
  }) => Effect.Effect<string, CliPrecondition | CliUnavailable>
}>()("@envoyos/cli/starter/Release/ImageRegistry") {
  /**
   * Docker with Buildx. The first build shows compile failures. The second reuses its cache, pushes and writes the
   * pushed digest to a metadata file, so the digest comes from the registry push rather than a local image ID.
   */
  static readonly layer = Layer.effect(
    ImageRegistry,
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

      const docker = (args: ReadonlyArray<string>) =>
        spawner.exitCode(ChildProcess.make("docker", args, { stdout: "inherit", stderr: "inherit" })).pipe(
          Effect.mapError(() =>
            new CliPrecondition({ message: "Docker is not available.", next: "Install Docker and start it." })
          )
        )

      const push = Effect.fn("ImageRegistry.push")(
        function*(input: { repository: string; tag: string; platform: string; source: string }) {
          const reference = input.repository + ":" + input.tag
          const registry = "https://" + input.repository.slice(0, input.repository.indexOf("/"))
          const common = [
            "--platform",
            input.platform,
            "--label",
            "org.opencontainers.image.source=" + input.source,
            "--tag",
            reference
          ]

          const built = yield* docker(["buildx", "build", ...common, "."])
          if (built !== 0) {
            return yield* new CliPrecondition({
              message: "docker build failed.",
              next: "Fix the errors above and run envoyos app release again."
            })
          }

          const directory = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-release-" }).pipe(
            Effect.mapError(() =>
              new CliPrecondition({ message: "Cannot create a temporary directory.", next: "Check free disk space." })
            )
          )
          const metadata = path.join(directory, "metadata.json")
          const pushed = yield* docker(["buildx", "build", ...common, "--push", "--metadata-file", metadata, "."])
          if (pushed !== 0) {
            return yield* new CliUnavailable({
              message: "The registry refused the image push. Sign in with docker login and check write access.",
              url: registry
            })
          }

          const { "containerimage.digest": digest } = yield* fs.readFileString(metadata).pipe(
            Effect.flatMap(Schema.decodeUnknownEffect(buildMetadata)),
            Effect.mapError(() =>
              new CliUnavailable({ message: "The registry push reported no image digest.", url: registry })
            )
          )

          return digest
        },
        Effect.scoped
      )

      return ImageRegistry.of({ push })
    })
  )
}

/**
 * The GitHub release feed: a `v<version>` release with a `release.json` asset, which `apps/host/src/Feed.ts` reads.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ReleaseFeed extends Context.Service<ReleaseFeed, {
  readonly exists: (repository: string, tag: string) => Effect.Effect<boolean, CliPrecondition>
  readonly publish: (input: {
    readonly repository: string
    readonly tag: string
    readonly title: string
    readonly notes: string
    readonly prerelease: boolean
    readonly file: string
  }) => Effect.Effect<void, CliPrecondition | CliUnavailable>
}>()("@envoyos/cli/starter/Release/ReleaseFeed") {
  /**
   * The GitHub CLI, signed in with `gh auth login` or `GH_TOKEN`.
   */
  static readonly layer = Layer.effect(
    ReleaseFeed,
    Effect.gen(function*() {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

      const gh = (args: ReadonlyArray<string>, output: "inherit" | "ignore") =>
        spawner.exitCode(ChildProcess.make("gh", args, { stdout: output, stderr: output })).pipe(
          Effect.mapError(() =>
            new CliPrecondition({
              message: "The GitHub CLI is not available.",
              next: "Install gh and sign in with gh auth login."
            })
          )
        )

      return ReleaseFeed.of({
        exists: (repository, tag) =>
          gh(["release", "view", tag, "--repo", repository, "--json", "tagName"], "ignore").pipe(
            Effect.map((code) => code === 0)
          ),
        publish: Effect.fn("ReleaseFeed.publish")(function*(input) {
          const code = yield* gh([
            "release",
            "create",
            input.tag,
            input.file,
            "--repo",
            input.repository,
            "--verify-tag",
            "--title",
            input.title,
            "--notes",
            input.notes,
            ...input.prerelease ? ["--prerelease", "--latest=false"] : []
          ], "inherit")
          if (code !== 0) {
            return yield* new CliUnavailable({
              message: "GitHub did not publish the release. Push the tag " + input.tag +
                " first and check gh auth status.",
              url: "https://github.com/" + input.repository + "/releases"
            })
          }
        })
      })
    })
  )
}

/**
 * Pushes the image, pins its digest into a release signed with the publisher key and publishes the release to the
 * feed. Every check that needs no network runs before the push, so a bad key, manifest or name never leaves an image
 * behind. `directory` receives `release.json`, the asset name the host's feed reader looks for.
 * @internal
 */
export const publish = Effect.fn("Release.publish")(function*(
  manifest: Manifest,
  options: {
    readonly image: string
    readonly repository: string
    readonly key: Redacted.Redacted<string>
    readonly minimum: number
    readonly maximum: number
    readonly platform: string
    readonly through: string
    readonly notes: string
    readonly imagePlatform: string
    readonly directory: string
  }
) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const registry = yield* ImageRegistry
  const feed = yield* ReleaseFeed
  const { image, repository } = options
  const tag = "v" + manifest.version

  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    return yield* new CliUsage({ message: "Name the GitHub repository as owner/name with --repository." })
  }
  if (image.includes("@") || image.lastIndexOf(":") > image.lastIndexOf("/")) {
    return yield* new CliUsage({
      message: "Name the image repository without a tag or digest, such as ghcr.io/owner/app."
    })
  }
  if (options.through && !options.platform) {
    return yield* new CliUsage({ message: "Supply --platform with --through." })
  }

  const metadata = {
    ...options.platform
      ? { platform: { minimum: options.platform, ...options.through ? { maximum: options.through } : {} } }
      : {},
    ...options.notes ? { notes: options.notes } : {}
  }
  const sign = (pinned: string) =>
    signRelease(manifest, pinned, options.minimum, options.maximum, Redacted.value(options.key), metadata)

  // A placeholder digest has the final length, so this checks the key, manifest, image name and size up front.
  const trial = yield* sign(image + "@sha256:" + "0".repeat(64))
  if (Buffer.byteLength(JSON.stringify(trial.signed) + "\n") > fileLimit) {
    return yield* new CliPrecondition({
      message: "The signed release would exceed 150 kB.",
      next: "Shorten the guides, settings or notes in app.ts."
    })
  }
  if (yield* feed.exists(repository, tag)) {
    return yield* new CliPrecondition({
      message: "Release " + tag + " already exists in " + repository + ".",
      next: "Raise the version in app.ts and package.json."
    })
  }

  const digest = yield* registry.push({
    repository: image,
    tag: manifest.version,
    platform: options.imagePlatform,
    source: "https://github.com/" + repository
  })

  const pinned = image + "@" + digest
  const { signed, publisher } = yield* sign(pinned)
  const file = path.join(options.directory, "release.json")
  yield* fs.writeFileString(file, JSON.stringify(signed) + "\n").pipe(
    Effect.mapError(() =>
      new CliPrecondition({ message: "Cannot write " + file + ".", next: "Check that the directory is writable." })
    )
  )

  yield* feed.publish({
    repository,
    tag,
    title: manifest.name + " " + manifest.version,
    notes: options.notes,
    prerelease: manifest.version.includes("-"),
    file
  })

  const result = {
    image: pinned,
    publisher,
    release: "https://github.com/" + repository + "/releases/tag/" + tag
  }
  yield* Console.log(JSON.stringify(result, null, 2))

  return result
})
