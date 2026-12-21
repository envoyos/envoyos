import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { generateKeyPairSync } from "node:crypto"
import { signRelease } from "../src/AppRelease.ts"
import { authenticate, compatible, inWindow, permits } from "../src/Feed.ts"
import { permissionChanges } from "../src/Updates.ts"

it.effect("binds the release feed to the installed publisher, app, tag and signed platform limits", () =>
  Effect.gen(function*() {
    const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
    const manifest = {
      format: 1,
      id: "journal",
      profile: "data",
      name: "Journal",
      description: "Private notes",
      version: "1.2.0",
      surfaces: ["web", "api"],
      capabilities: { required: ["entries.read"], optional: [] },
      database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
    } as const
    const { signed, publisher } = yield* signRelease(
      manifest,
      "ghcr.io/example/journal@sha256:" + "f".repeat(64),
      1,
      2,
      key,
      { platform: { minimum: "1.0.0", maximum: "1.2.0" }, notes: "New search" }
    )
    const source = JSON.stringify(signed)
    const { release } = yield* authenticate(source, "journal", publisher, "1.2.0")
    assert.isTrue(compatible(release, "1.0.0"))
    assert.isTrue(compatible(release, "1.2.0"))
    assert.isFalse(compatible(release, "1.0.0-beta.1"))
    assert.isFalse(compatible(release, "1.2.1"))
    for (const attempt of [
      authenticate(source, "journal", "0".repeat(64), "1.2.0"),
      authenticate(source, "example", publisher, "1.2.0"),
      authenticate(source, "journal", publisher, "1.3.0")
    ]) assert.strictEqual(yield* Effect.flip(attempt), "Publisher, app or release tag changed.")

    yield* authenticate(source.replace("New search", "New permissions"), "journal", publisher, "1.2.0").pipe(
      expectFailure({ _tag: "ReleaseError", reason: "Signature" })
    )
  }))

it.each(
  [
    { mode: "manual", patch: false, minor: false, beta: false },
    { mode: "pinned", patch: false, minor: false, beta: false },
    { mode: "stable", patch: true, minor: true, beta: false },
    { mode: "patch", patch: true, minor: false, beta: false },
    { mode: "beta", patch: true, minor: true, beta: true }
  ] as const
)("keeps automatic releases within the $mode channel", ({ mode, patch, minor, beta }) => {
  assert.isFalse(permits(mode, "1.2.0", "1.2.0"))
  assert.isFalse(permits(mode, "1.2.0", "1.1.0"))
  assert.strictEqual(permits(mode, "1.2.0", "1.2.1"), patch)
  assert.strictEqual(permits(mode, "1.2.0", "1.3.0"), minor)
  assert.strictEqual(permits(mode, "1.2.0", "1.3.0-beta.0"), beta)
})

it("keeps automatic releases within the maintenance hour", () => {
  const zone = "America/New_York"
  assert.isFalse(inWindow({ zone, hour: 2 }, Date.parse("2026-03-08T07:00Z")))
  assert.isTrue(inWindow({ zone, hour: 3 }, Date.parse("2026-03-08T07:00Z")))
  assert.isTrue(inWindow({ zone: "Asia/Kolkata", hour: 0 }, Date.parse("2026-01-01T18:30Z")))
})

it("requires review for removed or new required grants and never opts in to new optional access", () => {
  assert.deepStrictEqual(
    permissionChanges(["read", "edit", "archive"], { required: ["read", "delete"], optional: ["edit", "notify"] }),
    { added: ["delete"], removed: ["archive"], retained: ["edit"] }
  )
})
