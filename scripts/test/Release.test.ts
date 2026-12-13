import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Path, PlatformError } from "effect"
import { generateKeyPairSync } from "node:crypto"

import { compareVersions, decodeRelease, encodeRelease, type Release } from "../distribution/Manifest.ts"
import { upgradeProblem } from "../host/Installation.ts"
import { activate, stage } from "../release/Site.ts"

it.effect("preserves old lazy assets and leaves the active release unchanged on incomplete rollback", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const { join } = yield* Path.Path

    const directory = "research/scratchpad"
    yield* fs.makeDirectory(directory, { recursive: true })
    const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "release-" })

    const dist = join(root, "alpha/dist")
    const active = join(root, "current/alpha")

    const publish = Effect.fnUntraced(function*(revision: string) {
      const path = "assets/" + revision + ".js"

      yield* fs.writeFileString(join(dist, "revision.txt"), revision)
      yield* fs.writeFileString(join(dist, "index.html"), "<script src=\"/assets/main.js\"></script>" + revision)
      yield* fs.writeFileString(join(dist, path), revision)
      yield* fs.writeFileString(
        join(dist, ".vite/manifest.json"),
        JSON.stringify({
          "index.html": { file: "assets/main.js", dynamicImports: ["details"] },
          details: { file: path }
        })
      )

      yield* stage(root, {
        revision,
        image: "sha256:" + "b".repeat(64),
        domain: "os.localhost",
        disabled: ["beta"]
      }, root)
      yield* activate(root, revision)
    })

    yield* fs.makeDirectory(join(dist, "assets"), { recursive: true })
    yield* fs.makeDirectory(join(dist, ".vite"))
    yield* fs.writeFileString(join(dist, "assets/main.js"), "shared")

    yield* publish("A")
    yield* publish("B")

    assert.strictEqual(yield* fs.readFileString(join(active, "assets/A.js")), "A")

    yield* fs.remove(join(active, "assets/A.js"))
    const failure = yield* Effect.flip(activate(root, "A"))

    assert.isTrue(PlatformError.isPlatformError(failure) && failure.reason._tag === "NotFound")
    assert.strictEqual(
      yield* fs.readFileString(join(active, "index.html")),
      "<script src=\"/assets/main.js\"></script>B"
    )
  }).pipe(Effect.provide(NodeServices.layer)))

it("accepts an authenticated release and rejects image substitution or a different publisher", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
    publicKeyEncoding: { format: "pem", type: "spki" }
  })
  const digest = "a".repeat(64)
  const release: Release = {
    version: "1.0.0",
    revision: "a".repeat(40),
    channel: "stable",
    images: {
      server: "ghcr.io/example/os/server@sha256:" + digest,
      web: "ghcr.io/example/os/web@sha256:" + digest,
      recovery: "ghcr.io/example/os/recovery@sha256:" + digest
    },
    installer: { url: "https://example.org/os.tar.gz", sha256: digest },
    migrations: ["20261213161830_baseline:" + digest],
    apps: [{ id: "tide", name: "Tide" }]
  }
  const next = { ...release, version: "1.1.0" }
  assert.match(upgradeProblem(next, release) ?? "", /Older/)
  assert.match(upgradeProblem(release, { ...release, apps: [] }) ?? "", /changed/)
  assert.match(upgradeProblem(release, { ...next, migrations: [] }) ?? "", /diverges/)
  assert.strictEqual(
    upgradeProblem(release, { ...next, migrations: [...release.migrations, "new:" + digest] }),
    undefined
  )
  const raw = encodeRelease(release, privateKey)
  const other = generateKeyPairSync("ed25519").publicKey.export({ format: "pem", type: "spki" }).toString()
  const changed = { ...release, images: { ...release.images, web: release.images.web.replace(digest, "b".repeat(64)) } }
  const forged = JSON.stringify({
    ...JSON.parse(raw),
    payload: Buffer.from(JSON.stringify(changed)).toString("base64")
  })

  assert.deepStrictEqual(decodeRelease(raw, publicKey), release)
  assert.throws(() => decodeRelease(raw, other), /signature/)
  assert.throws(() => decodeRelease(forged, publicKey), /signature/)
  assert.throws(() =>
    encodeRelease({ ...release, images: { ...release.images, web: "ghcr.io/example/os/web:latest" } }, privateKey)
  )
})

it("orders update candidates numerically across beta and final versions", () => {
  const versions = ["0.9.3", "0.10.0-beta.2", "0.10.0-beta.11", "0.10.0", "1.0.0"]

  assert.deepStrictEqual([...versions].reverse().sort(compareVersions), versions)
})
