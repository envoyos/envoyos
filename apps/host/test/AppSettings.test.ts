/**
 * App settings the host owns: the pinned Tide publisher, generated secrets and their retention on update.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem } from "effect"
import { generateKeyPairSync } from "node:crypto"

import { Deployment } from "../src/AppCompose.ts"
import { previousVersion, retainVersion } from "../src/AppImages.ts"
import { readSigned, signRelease } from "../src/AppRelease.ts"
import { environment, saved, tidePublisher } from "../src/AppSettings.ts"
import { tideCatalog } from "./fixtures/Tide.ts"

layer(NodeServices.layer)("AppSettings", (it) => {
  it.effect("pins the Tide publisher and retains the signed extension and private salt on update", () =>
    Effect.gen(function*() {
      const { release, publisher } = yield* readSigned(tideCatalog)
      assert.strictEqual(publisher, tidePublisher)
      assert.strictEqual(release.manifest.id, "tide")

      const settings = [
        {
          key: "TIDE_EXTENSION_ORIGIN",
          kind: "extension-origin",
          extensionId: "jcbcablfcefaegbmofdcnejcilajdpif",
          label: "Extension",
          required: true
        },
        { key: "TIDE_AUDIT_IP_SALT", kind: "secret", label: "Audit salt", required: true, generated: true }
      ] as const
      const manifest = {
        format: 1,
        id: "tide",
        profile: "data",
        name: "Tide",
        description: "Settings fixture",
        version: "1.0.0-test",
        surfaces: ["web", "api"],
        database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
        capabilities: { required: [], optional: [] },
        settings
      } as const
      const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
      const image = "docker.io/local/fixture@sha256:" + "a".repeat(64)
      const signed = yield* signRelease(manifest, image, 1, 1, key)
      const fields = signed.release.manifest.settings!
      const { extensionId: _id, ...unbound } = settings[0]

      yield* signRelease({ ...manifest, settings: [unbound] }, image, 1, 1, key).pipe(
        expectFailure({ _tag: "HostUsage", message: "Invalid application manifest." })
      )

      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory("research/scratchpad", { recursive: true })
      const dir = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad" })

      const initial = yield* environment(fields, {}, {})
      yield* fs.writeFileString(dir + "/settings.env", initial)
      const previous = yield* saved(dir)
      const update = yield* signRelease({ ...manifest, version: "1.0.1-test" }, image, 1, 1, key)

      assert.deepEqual(Object.keys(previous), ["TIDE_EXTENSION_ORIGIN", "TIDE_AUDIT_IP_SALT"])
      assert.strictEqual(previous.TIDE_EXTENSION_ORIGIN, "chrome-extension://jcbcablfcefaegbmofdcnejcilajdpif")
      assert.match(previous.TIDE_AUDIT_IP_SALT, /^[a-f0-9]{64}$/)
      assert.strictEqual(yield* environment(update.release.manifest.settings!, previous, {}), initial)
      assert.notStrictEqual(yield* environment(fields, {}, {}), initial)

      const app = {
        id: Deployment.fields.id.make("f29364ca-1158-4589-973a-027d2486aabb"),
        project: "primary",
        slug: manifest.id,
        origin: "https://tide.example.org",
        issuer: "https://api.example.org",
        version: update.release.version,
        image,
        manual: false,
        managed: true,
        port: 4101
      }
      yield* fs.writeFileString(dir + "/release.json", JSON.stringify(update.signed))
      yield* fs.writeFileString(dir + "/rollback.json", JSON.stringify(signed.signed))
      const next = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad" })

      // Reapproving the same release with different grants must preserve the earlier rollback.
      yield* retainVersion(next, { app, dir }, update.digest)
      assert.strictEqual((yield* previousVersion(next, app))?.digest, signed.digest)

      yield* environment(fields, {}, { NODE_OPTIONS: "bad" }).pipe(expectFailure({ _tag: "HostUsage" }))
      yield* environment(fields, previous, { TIDE_AUDIT_IP_SALT: "" }).pipe(
        expectFailure({ _tag: "HostUsage", message: "The host sets TIDE_AUDIT_IP_SALT." })
      )
      yield* environment(fields, previous, { TIDE_EXTENSION_ORIGIN: "chrome-extension://" + "b".repeat(32) }).pipe(
        expectFailure({ _tag: "HostUsage", message: "The host sets TIDE_EXTENSION_ORIGIN." })
      )
      yield* environment([{ ...fields[0], extensionId: "b".repeat(32) }], previous, {}).pipe(
        expectFailure({ _tag: "HostUsage", message: "Check the value for TIDE_EXTENSION_ORIGIN." })
      )
    }))
})
