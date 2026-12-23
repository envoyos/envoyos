/**
 * `envoyos app release`: digest pinning, signing and publishing, checked against the host's install and update paths.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Layer, Option, Path, Redacted, Sink, Stream } from "effect"
import { ChildProcessSpawner } from "effect/process"
import { generateKeyPairSync } from "node:crypto"
import { writeFileSync } from "node:fs"

import { readSigned } from "../../../host/src/AppRelease.ts"
import { authenticate } from "../../../host/src/Feed.ts"
import { CliPrecondition, CliUnavailable } from "../../src/Failure.ts"
import { ImageRegistry, publish, ReleaseFeed, schemaRange } from "../../src/starter/Release.ts"

const manifest = {
  format: 1,
  id: "notes",
  profile: "data",
  name: "Notes",
  description: "Private notes",
  version: "1.2.0",
  surfaces: ["web", "api"],
  capabilities: { required: ["notes.read"], optional: [] },
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
} as const

const digest = "sha256:" + "c".repeat(64)

const publisherKey = () =>
  Redacted.make(generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString())

// The registry and feed record what reached them, so a test can show a refused release never pushed an image.
const services = (options: { readonly published?: ReadonlyArray<string> } = {}) => {
  const pushes: Array<{ repository: string; tag: string; platform: string; source: string }> = []
  const releases: Array<{ repository: string; tag: string; prerelease: boolean; source: string }> = []
  const known = new Set(options.published)

  const layer = Layer.mergeAll(
    Layer.succeed(ImageRegistry)({
      push: (input) => Effect.sync(() => (pushes.push(input), digest))
    }),
    Layer.effect(ReleaseFeed)(Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path

      return {
        exists: (repository, tag) => Effect.succeed(known.has(repository + "@" + tag)),
        publish: (input) =>
          fs.readFileString(input.file).pipe(
            Effect.orDie,
            Effect.map((source) => {
              assert.strictEqual(path.basename(input.file), "release.json")
              releases.push({ repository: input.repository, tag: input.tag, prerelease: input.prerelease, source })
            })
          )
      }
    }))
  )

  return { pushes, releases, layer }
}

const inputs = (directory: string) => ({
  image: "ghcr.io/author/notes",
  repository: "author/notes",
  key: publisherKey(),
  minimum: 1,
  maximum: 1,
  platform: "",
  through: "",
  notes: "Shared lists",
  imagePlatform: "linux/amd64",
  directory
})

it.effect("publishes a release pinned to the pushed digest that the host installs and updates from", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-release-" })
    const { pushes, releases, layer } = services()

    const result = yield* publish(manifest, inputs(directory)).pipe(Effect.provide(layer))

    assert.deepStrictEqual(pushes, [{
      repository: "ghcr.io/author/notes",
      tag: "1.2.0",
      platform: "linux/amd64",
      source: "https://github.com/author/notes"
    }])
    assert.strictEqual(result.image, "ghcr.io/author/notes@" + digest)
    assert.strictEqual(releases.length, 1)
    const [release] = releases
    assert.deepInclude(release, { repository: "author/notes", tag: "v1.2.0", prerelease: false })

    // `envoyos install` reads the file; host updates read the same bytes from the feed.
    const installed = yield* readSigned(directory + "/release.json")
    assert.strictEqual(installed.release.image, result.image)
    assert.strictEqual(installed.release.notes, "Shared lists")
    assert.strictEqual(installed.publisher, result.publisher)
    const updated = yield* authenticate(release.source, "notes", result.publisher, "1.2.0")
    assert.deepStrictEqual(updated.release, installed.release)
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("refuses before pushing when an input is wrong or the version is already published", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-release-" })
    const { pushes, releases, layer } = services({ published: ["author/notes@v1.2.0"] })
    const valid = inputs(directory)
    const refuse = (overrides: Partial<typeof valid>) =>
      publish(manifest, { ...valid, ...overrides }).pipe(Effect.provide(layer), Effect.flip)

    const tagged = yield* refuse({ image: "ghcr.io/author/notes:latest" })
    assert.deepInclude(tagged, { _tag: "CliUsage" })
    const repository = yield* refuse({ repository: "notes" })
    assert.deepInclude(repository, { _tag: "CliUsage" })
    const registry = yield* refuse({ image: "quay.io/author/notes" })
    assert.deepInclude(registry, { _tag: "HostUsage" })
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" })
    const key = yield* refuse({ key: Redacted.make(rsa.toString()) })
    assert.deepInclude(key, { _tag: "HostUsage", message: "Provide an Ed25519 private signing key." })
    const existing = yield* refuse({})
    assert.instanceOf(existing, CliPrecondition)
    assert.strictEqual(existing.message, "Release v1.2.0 already exists in author/notes.")

    assert.deepStrictEqual({ pushes, releases }, { pushes: [], releases: [] })
    assert.isFalse(yield* fs.exists(directory + "/release.json"))
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("derives the schema range from the migrations the release ships", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-schema-" })
    yield* fs.makeDirectory(directory + "/dist/server", { recursive: true })
    yield* fs.writeFileString(
      directory + "/dist/server/Migrations.js",
      "export const steps = [{ version: 1, sql: \"\" }, { version: 2, sql: \"\" }]\n"
    )
    const range = (minimum?: number, maximum?: number) =>
      schemaRange(
        manifest,
        { minimum: Option.fromUndefinedOr(minimum), maximum: Option.fromUndefinedOr(maximum) },
        directory
      )

    assert.deepStrictEqual(yield* range(), { minimum: 2, maximum: 2 })
    assert.deepStrictEqual(yield* range(1), { minimum: 1, maximum: 2 })
    assert.deepInclude(yield* range(undefined, 1).pipe(Effect.flip), { _tag: "CliUsage" })
    assert.deepInclude(yield* range(3).pipe(Effect.flip), { _tag: "CliUsage" })

    yield* fs.remove(directory + "/dist/server/Migrations.js")
    assert.deepInclude(yield* range().pipe(Effect.flip), { _tag: "CliPrecondition" })
    assert.deepStrictEqual(yield* range(undefined, 4), { minimum: 4, maximum: 4 })
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

// Docker answers by exit code and, for a push, a Buildx metadata file. The fake reads the requested path from argv.
const docker = (answers: { readonly build: number; readonly push: number; readonly metadata: string }) => {
  const calls: Array<ReadonlyArray<string>> = []
  const spawner = ChildProcessSpawner.make((command) =>
    Effect.sync(() => {
      const args = command._tag === "StandardCommand" ? command.args.map(String) : []
      calls.push(args)

      const metadata = args.indexOf("--metadata-file")
      if (metadata >= 0 && answers.push === 0) writeFileSync(args[metadata + 1], answers.metadata)

      const code = ChildProcessSpawner.ExitCode(metadata >= 0 ? answers.push : answers.build)

      return ChildProcessSpawner.makeHandle({
        pid: ChildProcessSpawner.ProcessId(1),
        exitCode: Effect.succeed(code),
        exitStatus: Effect.succeed({ _tag: "Exited", code }),
        isRunning: Effect.succeed(false),
        kill: () => Effect.void,
        stdin: Sink.drain,
        stdout: Stream.empty,
        stderr: Stream.empty,
        all: Stream.empty,
        getInputFd: () => Sink.drain,
        getOutputFd: () => Stream.empty,
        unref: Effect.succeed(Effect.void)
      })
    })
  )
  const layer = ImageRegistry.layer.pipe(
    Layer.provide(Layer.succeed(ChildProcessSpawner.ChildProcessSpawner)(spawner)),
    Layer.provide(NodeServices.layer)
  )

  return { calls, layer }
}

it.effect("reads the pushed digest from Docker and names the step that failed", () =>
  Effect.gen(function*() {
    const push = (answers: Parameters<typeof docker>[0]) => {
      const fake = docker(answers)
      const pushed = ImageRegistry.use((registry) =>
        registry.push({
          repository: "ghcr.io/author/notes",
          tag: "1.2.0",
          platform: "linux/amd64",
          source: "https://github.com/author/notes"
        })
      ).pipe(Effect.provide(fake.layer))

      return { calls: fake.calls, pushed }
    }
    const metadata = JSON.stringify({ "containerimage.digest": digest, "image.name": "ghcr.io/author/notes:1.2.0" })

    const success = push({ build: 0, push: 0, metadata })
    assert.strictEqual(yield* success.pushed, digest)
    const common = [
      "buildx",
      "build",
      "--platform",
      "linux/amd64",
      "--label",
      "org.opencontainers.image.source=https://github.com/author/notes",
      "--tag",
      "ghcr.io/author/notes:1.2.0"
    ]
    const [built, pushed] = success.calls
    assert.deepStrictEqual(built, [...common, "."])
    assert.deepStrictEqual(pushed.slice(0, -2), [...common, "--push", "--metadata-file"])

    const build = yield* push({ build: 1, push: 0, metadata }).pushed.pipe(Effect.flip)
    assert.deepInclude(build, { _tag: "CliPrecondition", message: "docker build failed." })
    const refused = yield* push({ build: 0, push: 1, metadata }).pushed.pipe(Effect.flip)
    assert.instanceOf(refused, CliUnavailable)
    assert.strictEqual(refused.url, "https://ghcr.io")
    const missing = yield* push({ build: 0, push: 0, metadata: "{}" }).pushed.pipe(Effect.flip)
    assert.deepInclude(missing, { _tag: "CliUnavailable", message: "The registry push reported no image digest." })
  }))
