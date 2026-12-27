/**
 * Which Tide release the catalog offers: the newest its publisher released, or the bundled one.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import type { Release } from "@envoyos/applications/Release"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { generateKeyPairSync } from "node:crypto"

import { catalog, type CatalogSource, offeredRelease, refreshCatalog } from "../src/AppCatalog.ts"
import { signRelease } from "../src/AppRelease.ts"

const makeKey = () => generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()

const sign = (version: string, key: string, minimum = "0.1.0-beta.1") => {
  const manifest: Release["manifest"] = {
    format: 1,
    id: "tide",
    profile: "data",
    name: "Tide",
    description: "People and posts",
    version,
    surfaces: ["web", "api"],
    capabilities: { required: ["entries.read"], optional: [] },
    database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
  }

  return signRelease(manifest, "ghcr.io/author/tide@sha256:" + "f".repeat(64), 1, 1, key, { platform: { minimum } })
}

// The bundled release is 1.0.0-beta.3, and GitHub lists the given releases.
const setup = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs.makeTempDirectoryScoped()
  const key = makeKey()
  const { signed, publisher } = yield* sign("1.0.0-beta.3", key)
  const source: CatalogSource = { bundled: directory + "/tide.json", newer: directory + "/newer.json", publisher }
  yield* fs.writeFileString(source.bundled, JSON.stringify(signed))

  const look = (releases: Record<string, unknown> | "down") =>
    refreshCatalog(source).pipe(
      Effect.provideService(
        HttpClient.HttpClient,
        HttpClient.make((request, url) => {
          if (releases === "down") {
            return Effect.succeed(HttpClientResponse.fromWeb(request, new Response("", { status: 503 })))
          }

          // As GitHub's API does.
          if (!request.headers["user-agent"]) {
            return Effect.succeed(HttpClientResponse.fromWeb(request, new Response("", { status: 403 })))
          }

          const versions = Object.keys(releases)
          const asset = url.pathname.match(/\/assets\/(\d+)$/)?.[1]
          const body = asset === undefined
            ? versions.map((version, id) => ({
              tag_name: "v" + version,
              draft: false,
              assets: [{ name: "release.json", id }]
            }))
            : releases[versions[Number(asset)]!]

          return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(JSON.stringify(body))))
        })
      )
    )
  const offered = Effect.map(offeredRelease(source), ({ release }) => release.version)

  return { key, source, look, offered }
})

it.effect("offers the newest release, and the bundled one once the newest is withdrawn", () =>
  Effect.gen(function*() {
    const { key, source, look, offered } = yield* setup
    assert.strictEqual(yield* offered, "1.0.0-beta.3")

    const older = yield* sign("1.0.0-beta.4", key)
    const newest = yield* sign("1.0.0-beta.5", key)
    yield* look({ "1.0.0-beta.4": older.signed, "1.0.0-beta.5": newest.signed })
    const [app] = yield* catalog(source)
    assert.deepStrictEqual([app?.version, app?.install?.digest], ["1.0.0-beta.5", newest.digest])

    yield* look({})
    assert.strictEqual(yield* offered, "1.0.0-beta.3")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("keeps its offer when the feed is down or the newest release is not the publisher's", () =>
  Effect.gen(function*() {
    const { key, look, offered } = yield* setup
    yield* look({ "1.0.0-beta.4": (yield* sign("1.0.0-beta.4", key)).signed })

    yield* look("down").pipe(expectFailure({ _tag: "RemoteUnavailable" }))
    const forged = yield* sign("1.0.0-beta.5", makeKey())
    yield* look({ "1.0.0-beta.5": forged.signed }).pipe(expectFailure({ _tag: "ReleaseRejected", reason: "Mismatch" }))

    assert.strictEqual(yield* offered, "1.0.0-beta.4")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("offers the bundled release when the newest needs a newer platform", () =>
  Effect.gen(function*() {
    const { key, look, offered } = yield* setup
    yield* look({ "1.0.0-beta.4": (yield* sign("1.0.0-beta.4", key, "99.0.0")).signed })

    assert.strictEqual(yield* offered, "1.0.0-beta.3")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("offers the bundled release over an older one found before an upgrade", () =>
  Effect.gen(function*() {
    const { key, source, offered } = yield* setup
    const fs = yield* FileSystem.FileSystem
    yield* fs.writeFileString(source.newer, JSON.stringify((yield* sign("1.0.0-beta.2", key)).signed))

    assert.strictEqual(yield* offered, "1.0.0-beta.3")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
