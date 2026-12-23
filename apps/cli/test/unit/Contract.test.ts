/**
 * `envoyos app contract`: the typed contract it generates from a provider's release, and `--check` refusing a stale one.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { client } from "@envoyos/sdk/Contracts"
import type { RunId } from "@envoyos/sdk/Identifiers"
import type { Manifest } from "@envoyos/sdk/Manifest"
import { Effect, FileSystem, Layer, Schema } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { generateKeyPairSync } from "node:crypto"

import { signRelease } from "../../../host/src/AppRelease.ts"
import { contract, generate } from "../../src/starter/Contract.ts"
import { contract as notes } from "../fixtures/contracts/notes.gen.ts"
import { provider } from "../fixtures/Provider.ts"

const golden = "apps/cli/test/fixtures/contracts/notes.gen.ts"

// Every source here is a file, so a download would be a bug.
const offline = Layer.succeed(HttpClient.HttpClient)(HttpClient.make(() => Effect.die("Unexpected download")))

const services = Layer.merge(NodeServices.layer, offline)

const written = Effect.fnUntraced(function*(name: string, value: unknown) {
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-contract-" })
  const file = directory + "/" + name
  yield* fs.writeFileString(file, JSON.stringify(value))

  return { directory, file }
})

// The provider publishes create v1 again with a different output, which Core would refuse on update.
const changed: Manifest = {
  ...provider,
  jobs: provider.jobs.map((job) =>
    job.name === "note.create.v1"
      ? { ...job, output: { ...job.output, required: ["id", "url"], properties: { id: {}, url: {} } } }
      : job
  )
}

it.effect("generates the committed contract from the provider manifest, byte for byte", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem

    const first = yield* generate(provider)
    const second = yield* generate(JSON.parse(JSON.stringify(provider)))

    assert.strictEqual(first.source, second.source)
    assert.strictEqual(first.source, yield* fs.readFileString(golden), "Regenerate " + golden + " after a change")
    assert.deepStrictEqual(first.digests.map(({ name, version }) => name + "@" + version), [
      "create@1",
      "create@2",
      "get@1"
    ])
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("marks a deprecated version for the compiler and in the contract", () =>
  Effect.gen(function*() {
    const { source } = yield* generate(provider)

    assert.match(source, /@deprecated Use create v2, which takes tags\.\n[^/]*\*\/\nexport const CreateV1Input /)
    assert.match(source, /@deprecated Use create v2, which takes tags\.\n[^/]*\*\/\n {6}v1: \{/)
    assert.deepStrictEqual(notes.operations.create.v1.deprecated, {
      message: "Use create v2, which takes tags.",
      replacement: { name: "create", version: 2 }
    })
    assert.notProperty(notes.operations.create.v2, "deprecated")
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("refuses a committed contract whose provider changed an operation version", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const { directory, file } = yield* written("manifest.json", provider)
    const out = directory + "/notes.gen.ts"
    yield* fs.writeFileString(out, yield* fs.readFileString(golden))
    yield* contract({ app: "notes", from: file, out, check: true })

    const { file: update } = yield* written("manifest.json", changed)
    const stale = yield* contract({ app: "notes", from: update, out, check: true }).pipe(Effect.flip)

    assert.deepInclude(stale, {
      _tag: "CliPrecondition",
      message: "The contract of notes create v1 changed or is new in " + out + "."
    })
    assert.strictEqual(yield* fs.readFileString(out), yield* fs.readFileString(golden))
  }).pipe(Effect.scoped, Effect.provide(services)))

it.effect("writes from a signed release and refuses one whose signature does not verify", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const pem = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
    const { signed } = yield* signRelease(provider, "ghcr.io/author/notes@sha256:" + "c".repeat(64), 1, 1, pem)
    const { directory, file } = yield* written("release.json", signed)
    const out = directory + "/src/contracts/notes.gen.ts"

    yield* contract({ app: "notes", from: file, out, check: false })
    assert.strictEqual(yield* fs.readFileString(out), yield* fs.readFileString(golden))

    const other = yield* contract({ app: "tasks", from: file, out, check: false }).pipe(Effect.flip)
    assert.deepInclude(other, { _tag: "CliUsage", message: file + " describes notes, not tasks." })

    const forged = yield* written("release.json", {
      ...signed,
      descriptor: signed.descriptor.replace("1.2.0", "1.2.1")
    })
    const refused = yield* contract({ app: "notes", from: forged.file, out, check: false }).pipe(Effect.flip)
    assert.deepInclude(refused, { _tag: "CliPrecondition" })
  }).pipe(Effect.scoped, Effect.provide(services)))

it.effect("downloads a GitHub release asset through its redirect, and only over HTTPS", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const pem = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
    const { signed } = yield* signRelease(provider, "ghcr.io/author/notes@sha256:" + "c".repeat(64), 1, 1, pem)
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-contract-" })
    const out = directory + "/notes.gen.ts"
    const asset = "https://github.com/author/notes/releases/download/v1.2.0/release.json"
    const github = (storage: string): Layer.Layer<HttpClient.HttpClient> =>
      Layer.succeed(HttpClient.HttpClient)(HttpClient.make((request) =>
        Effect.succeed(
          request.url === asset
            ? HttpClientResponse.fromWeb(request, new Response(null, { status: 302, headers: { location: storage } }))
            : HttpClientResponse.fromWeb(request, new Response(JSON.stringify(signed)))
        )
      ))

    yield* contract({ app: "notes", from: asset, out, check: false }).pipe(
      Effect.provide(github("https://objects.githubusercontent.com/release.json"))
    )
    assert.strictEqual(yield* fs.readFileString(out), yield* fs.readFileString(golden))

    const insecure = yield* contract({ app: "notes", from: asset, out, check: false }).pipe(
      Effect.provide(github("http://objects.githubusercontent.com/release.json")),
      Effect.flip
    )
    assert.deepInclude(insecure, { _tag: "CliUnavailable" })
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("stops on a schema Effect cannot express and names the operation", () =>
  Effect.gen(function*() {
    const unsupported: Manifest = {
      ...provider,
      jobs: provider.jobs.map((job) =>
        job.name === "note.get"
          ? { ...job, input: { type: "object", properties: { ids: { type: "array", contains: { type: "string" } } } } }
          : job
      )
    }

    const failure = yield* generate(unsupported).pipe(Effect.flip)

    assert.include(failure.message, "Cannot generate the input schema of notes get v1.")
  }))

it.effect("calls through the generated contract with typed input and decoded output", () =>
  Effect.gen(function*() {
    const sent: Array<unknown> = []
    const run = "00000000-0000-4000-8000-000000000001" as RunId
    const notesClient = client(notes, {
      call: <A>(
        provider: string,
        name: string,
        version: number,
        input: Schema.JsonObject,
        options: { readonly key: string; readonly output?: Schema.Decoder<A> | undefined }
      ) => {
        sent.push({ provider, name, version, input, key: options.key })

        return Schema.decodeUnknownEffect(options.output ?? Schema.Never)({ id: "n1" }).pipe(
          Effect.orDie,
          Effect.map((output) => ({ provider, name, version, run, status: "succeeded" as const, output }))
        )
      },
      inspect: (target) => Effect.succeed({ ...target, status: "running" }),
      cancel: (target) => Effect.succeed({ ...target, status: "cancelled" })
    })

    const created = yield* notesClient.create.v2.call({ title: "Plan", pinned: true }, { key: "plan" })
    // @ts-expect-error create v2 requires `pinned`.
    const missing = yield* notesClient.create.v2.call({ title: "" }, { key: "empty" }).pipe(Effect.flip)

    assert.deepStrictEqual(sent, [{
      provider: "notes",
      name: "create",
      version: 2,
      input: { title: "Plan", pinned: true },
      key: "plan"
    }])
    assert.strictEqual(created.output?.id, "n1")
    assert.deepInclude(missing, { _tag: "ServiceError", reason: "Invalid" })
    assert.include(missing.detail, "[\"title\"]")
    assert.deepInclude(yield* notesClient.get.v1.inspect(created), { provider: "notes", name: "get", version: 1, run })
  }))
