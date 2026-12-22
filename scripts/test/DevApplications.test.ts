/**
 * Local apps in `pnpm dev`: stable identities across rebuilds and credentials kept out of Vite and the app.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Effect, FileSystem, Redacted } from "effect"

import { localApplication } from "../dev/Applications.ts"
import { overlay } from "../dev/Live.ts"

layer(NodeServices.layer)("DevApplications", (it) => {
  it.effect("keeps app data across rebuilds without sharing migration credentials with Vite or the app", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory("research/scratchpad", { recursive: true })
      const cwd = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix: "dev-" })
      const input = {
        root: cwd,
        tag: "demo",
        image: "sha256:" + "a".repeat(64),
        port: "22000",
        vault: Redacted.make("test")
      }
      const declaration = (id: string) => JSON.stringify({
        application: {
          format: 1,
          id,
          name: "Journal",
          profile: "data",
          description: "Private notes",
          version: "1.0.0",
          surfaces: ["web", "api"],
          capabilities: { required: ["entries.read"], optional: [] },
          database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
        }
      })
      const first = yield* localApplication(input, declaration("journal"))
      const rebuilt = yield* localApplication({ ...input, image: "sha256:" + "b".repeat(64) }, declaration("journal"))
      const other = yield* localApplication(input, declaration("notes"))

      assert.strictEqual(first.id, rebuilt.id)
      assert.strictEqual(Redacted.value(first.password), Redacted.value(rebuilt.password))
      assert.notStrictEqual(other.id, first.id)
      assert.notStrictEqual(Redacted.value(other.password), Redacted.value(first.password))
      assert.strictEqual((yield* Effect.flip(localApplication(input, declaration("console"))))._tag, "DevSetupInvalid")

      const compose = yield* overlay("workspace-test", [first, other], input.port, false)
      const { services } = JSON.parse(compose)
      assert.notInclude(compose, Redacted.value(first.migrator))
      assert.notInclude(compose, "ENVOYOS_DEV_SEED")
      const runtime = services["app-journal"].environment
      assert.equal(runtime.DATABASE_POOL_MAX, "3")
      assert.equal(runtime.ENVOYOS_TRANSPORT, "private")
      assert.equal(runtime.ENVOYOS_ORIGIN, "https://journal.os.localhost:22000")
      assert.include(runtime.DATABASE_URL, Redacted.value(first.password))
      delete services["app-journal"]
      assert.notInclude(JSON.stringify(services), Redacted.value(first.credential))
      assert.notInclude(JSON.stringify(services), Redacted.value(first.password))
    }))
})
