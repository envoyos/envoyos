/**
 * How a signed release descriptor verifies: over canonical JSON, with a pinned descriptor format.
 */
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { generateKeyPairSync, sign } from "node:crypto"

import { digestManifest, signingBytes, verify } from "../src/Release.ts"

const keys = generateKeyPairSync("ed25519")

const signed = (descriptor: string) => ({
  descriptor,
  publicKey: keys.publicKey.export({ format: "der", type: "spki" }).toString("base64url"),
  signature: sign(null, signingBytes(descriptor), keys.privateKey).toString("base64url")
})

// Keys deliberately out of declaration order, at both levels.
const manifest = {
  version: "1.0.0",
  surfaces: ["web", "api"],
  profile: "data",
  name: "Journal",
  id: "journal",
  format: 1,
  description: "Private notes",
  capabilities: { optional: [], required: ["entries.read"] },
  database: { requiresIssuer: true, workflows: 0, listeners: 0, recommended: 3, minimum: 2 }
}

const descriptor = (fields: Record<string, unknown> = {}) => ({
  version: "1.0.0",
  schema: { max: 1, min: 1 },
  features: ["postgres", "http", "sessions"],
  issued: 1766448000000,
  format: 1,
  apiMajor: 1,
  image: "ghcr.io/author/journal@sha256:" + "f".repeat(64),
  manifestDigest: digestManifest(manifest),
  manifest,
  ...fields
})

it.effect("verifies a descriptor whatever its key order, and only the signed bytes", () =>
  Effect.gen(function*() {
    const source = JSON.stringify(descriptor())
    const { release } = yield* verify(signed(source))
    assert.strictEqual(release.manifest.id, "journal")
    assert.strictEqual(release.issued, 1766448000000)

    const tampered = { ...signed(source), descriptor: source.replace("entries.read", "entries.write") }
    assert.strictEqual((yield* Effect.flip(verify(tampered))).reason, "Signature")

    const digest = JSON.stringify(descriptor({ manifestDigest: "0".repeat(64) }))
    assert.strictEqual((yield* Effect.flip(verify(signed(digest)))).reason, "Incompatible")
  }))

it.effect("rejects a descriptor format this platform does not know before reading anything else", () =>
  Effect.gen(function*() {
    for (const format of [2, "1", undefined]) {
      const source = JSON.stringify(descriptor({ format, manifest: { future: true } }))
      assert.strictEqual((yield* Effect.flip(verify(signed(source)))).reason, "Unsupported")
    }

    const expired = JSON.stringify(descriptor({ expires: 1766448000000 }))
    assert.strictEqual((yield* Effect.flip(verify(signed(expired)))).reason, "Incompatible")
  }))
