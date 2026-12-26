/**
 * One-step installs of a catalog app: which releases the host offers, what the single approval covers, and how an
 * interrupted install continues.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import type { Release } from "@envoyos/applications/Release"
import type { Review } from "@envoyos/protocol/Agent"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, FileSystem, Layer, Path, Ref } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { generateKeyPairSync } from "node:crypto"
import process from "node:process"

import { install, needsReview } from "../src/AppInstall.ts"
import type { OperatorHost } from "../src/AppOperator.ts"
import { signRelease } from "../src/AppRelease.ts"
import { catalog } from "../src/AppReview.ts"
import { OperatorRefused } from "../src/HostError.ts"
import { dockerScript, fakeDocker } from "./fixtures/Docker.ts"

type Manifest = Release["manifest"]

const id = "0c63f4d7-f189-4cb1-a25c-11d1e7cee90e"
const manifest: Manifest = {
  format: 1,
  id: "tide",
  profile: "data",
  name: "Tide",
  description: "People and posts",
  version: "1.0.0",
  surfaces: ["web", "api"],
  capabilities: { required: ["entries.read"], optional: ["entries.write", "search.write"] },
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
  settings: [
    { key: "TIDE_KEY", kind: "secret", label: "Key", required: true, generated: true },
    { key: "TIDE_LIMIT", kind: "number", label: "Limit", required: false }
  ]
}

// The catalog trusts one publisher key, so each test signs its release and names that key as the trusted one.
const bundled = Effect.fnUntraced(function*(changes: Partial<Manifest> = {}) {
  const fs = yield* FileSystem.FileSystem
  const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
  const image = "ghcr.io/author/tide@sha256:" + "f".repeat(64)
  const { signed, publisher, digest } = yield* signRelease({ ...manifest, ...changes }, image, 1, 1, key)
  const file = (yield* fs.makeTempDirectoryScoped()) + "/tide.json"
  yield* fs.writeFileString(file, JSON.stringify(signed))

  return { file, publisher, digest }
})

const offer = Effect.fnUntraced(function*(changes?: Partial<Manifest>) {
  const { file, publisher } = yield* bundled(changes)

  return (yield* catalog(file, publisher))[0]?.install
})

// A host whose public route answers with the proof its edge was given. Core's operator plans the install and then
// refuses to apply it, so a test sees every request without starting a container.
const makeHost = Effect.gen(function*() {
  const directory = yield* dockerScript(`
case "$*" in
  *meminfo*) printf '4096\\n2048\\n0.5\\n4\\n10000 8000\\n' ;;
  "image inspect"*) echo 1000 ;;
  "exec -i edge"*) cat >"$(dirname "$0")/proof" ;;
  *psql*) cat >/dev/null ;;
esac`)
  const fs = yield* FileSystem.FileSystem
  const cwd = process.cwd()
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(directory)), () => Effect.sync(() => process.chdir(cwd)))

  const requests = yield* Ref.make<ReadonlyArray<Record<string, unknown>>>([])
  const host: OperatorHost = {
    issuer: "https://api.example.test",
    project: "os-0123456789abcdef",
    domain: "example.test",
    managed: true,
    server: "server",
    edge: Effect.succeed("edge"),
    postgres: Effect.succeed("postgres"),
    https: Effect.die("Unexpected local HTTPS request"),
    backup: Effect.die("Unexpected backup request"),
    request: Effect.fnUntraced(function*(body: object) {
      const sent: Record<string, unknown> = { ...body }
      yield* Ref.update(requests, (all) => [...all, sent])

      if (sent["action"] === "list") return []
      if (sent["action"] === "plan") {
        return {
          hash: "a".repeat(64),
          id,
          revision: 0,
          links: [],
          confirm: [],
          uses: [],
          requests: [],
          warnings: []
        }
      }

      return yield* new OperatorRefused({ code: "Failed", message: "Core stopped here." })
    })
  }
  const route = HttpClient.make((request, url) =>
    fs.readFileString(directory + "/proof").pipe(
      Effect.orDie,
      Effect.map((proof) =>
        HttpClientResponse.fromWeb(request, new Response(proof, { headers: { "x-envoyos-host": url.hostname } }))
      )
    )
  )
  const layer = Layer.mergeAll(
    fakeDocker(directory),
    Layer.succeed(HttpClient.HttpClient, route),
    ConfigProvider.layer(ConfigProvider.fromUnknown({ OS_DOMAIN: "example.test" }))
  )

  return { host, layer, actions: Effect.map(Ref.getAndSet(requests, []), (all) => all) }
})

const services = Layer.mergeAll(NodeServices.layer, Path.layer)

it.effect("offers a one-step install only when the owner has nothing to fill in or choose", () =>
  Effect.gen(function*() {
    const { file, publisher, digest } = yield* bundled()
    assert.deepStrictEqual((yield* catalog(file, publisher))[0]?.install, { digest, ...manifest.capabilities })

    const settings = manifest.settings ?? []
    const extension = {
      key: "TIDE_EXTENSION",
      kind: "extension-origin",
      label: "Extension",
      required: true,
      extensionId: "a".repeat(32)
    } as const
    assert.isDefined(yield* offer({ settings: [...settings, extension] }))

    const answer = { key: "TIDE_TOKEN", kind: "secret", label: "Token", required: true } as const
    assert.isUndefined(yield* offer({ settings: [...settings, answer] }))

    const required = [...manifest.capabilities.required, "references.resolve"]
    const uses = [{ app: "drive", purpose: "Link files", required: false, references: true }] as const
    assert.isUndefined(yield* offer({ uses, capabilities: { ...manifest.capabilities, required } }))
  }).pipe(Effect.scoped, Effect.provide(services)))

it.effect("installs the release the owner saw with its permissions, and continues after an interruption", () =>
  Effect.gen(function*() {
    const { file, publisher, digest } = yield* bundled()
    const { host, layer, actions } = yield* makeHost
    const request = { action: "install", slug: "tide", digest, label: "" } as const
    const run = <E>(
      changes: Partial<typeof request> | { digest: string },
      kept: typeof Review.Type | null,
      keep: (plan: typeof Review.Type) => Effect.Effect<void, E>
    ) => install(host, { ...request, ...changes }, kept, keep, { file, publisher }).pipe(Effect.provide(layer))

    yield* run({ digest: "b".repeat(64) }, null, () => Effect.void).pipe(expectFailure({ _tag: "ReviewChanged" }))
    assert.deepStrictEqual(yield* actions, [])

    // The agent stops right after it stores the plan.
    const plan = yield* Effect.flip(run({}, null, (plan) => Effect.fail({ _tag: "Stopped" as const, plan })))
    if (plan._tag !== "Stopped") return assert.fail(plan.message)
    const planned = yield* actions
    assert.deepStrictEqual(planned.map((item) => item["action"]), ["list", "plan"])
    assert.deepStrictEqual(planned[1]?.["grants"], ["entries.read", "entries.write", "search.write"])

    yield* run({}, plan.plan, () => Effect.die("Planned twice")).pipe(
      expectFailure({ _tag: "OperatorRefused", message: "Core stopped here." })
    )
    assert.deepStrictEqual((yield* actions).map((item) => item["action"]), ["apply"])

    // A stored plan that was waiting for the owner's approval is planned again, never applied.
    yield* run({}, { ...plan.plan, reinstall: true }, () => Effect.fail({ _tag: "Stopped" as const })).pipe(
      expectFailure({ _tag: "Stopped" })
    )
    assert.deepStrictEqual((yield* actions).map((item) => item["action"]), ["list", "plan"])
  }).pipe(Effect.scoped, Effect.provide(services)))

it("leaves a plan that reaches past the new app to the owner", () => {
  const plan = {
    update: false,
    reinstall: false,
    uses: [],
    requests: [],
    warnings: []
  } as unknown as typeof Review.Type
  const reaches = [
    { update: true },
    { reinstall: true },
    { warnings: ["Journal loses find_person."] },
    { requests: [{}] },
    { uses: [{}] }
  ]

  assert.isFalse(needsReview(plan))
  for (const change of reaches) assert.isTrue(needsReview({ ...plan, ...change } as typeof plan))
})
