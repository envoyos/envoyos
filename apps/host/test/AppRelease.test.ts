/**
 * Signed application releases: manifest validation, binding authority and the image to the publisher, and the
 * bundled Tide catalog the agent offers.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { verify } from "@envoyos/applications/Release"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { generateKeyPairSync } from "node:crypto"

import { signRelease } from "../src/AppRelease.ts"
import { catalog, offered } from "../src/AppReview.ts"
import { tideCatalog } from "./fixtures/Tide.ts"

it.effect("binds application authority and the image to the publisher before installation", () =>
  Effect.gen(function*() {
    const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
    const manifest = {
      format: 1,
      id: "journal",
      profile: "data",
      name: "Journal",
      description: "Private notes",
      version: "1.0.0",
      surfaces: ["web", "api"],
      capabilities: { required: ["entries.read"], optional: ["entries.write"] },
      database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
    } as const
    const image = "ghcr.io/author/journal@sha256:" + "f".repeat(64)
    const { profile: _profile, ...missing } = manifest
    // A manifest without a profile cannot type-check, but a host still refuses one it reads from disk.
    yield* signRelease({ ...missing, surfaces: ["web"] } as unknown as typeof manifest, image, 1, 2, key).pipe(
      expectFailure({ _tag: "HostUsage", message: "Invalid application manifest." })
    )

    const { signed, publisher } = yield* signRelease(manifest, image, 1, 2, key)
    const verified = yield* verify(signed)
    assert.strictEqual(verified.publisher, publisher)
    assert.deepStrictEqual(verified.release.manifest, manifest)

    const withGuides = (instructions: string) => ({
      ...manifest,
      capabilities: { ...manifest.capabilities, optional: ["mcp.skills"] },
      mcp: { skills: ["reading", "writing", "editing"].map((name) => ({ name, description: name, instructions })) }
    })
    const guided = yield* signRelease(withGuides("a".repeat(24000)), image, 1, 2, key)
    assert.strictEqual((yield* verify(guided.signed)).publisher, publisher)
    yield* signRelease(withGuides("é".repeat(24000)), image, 1, 2, key).pipe(
      expectFailure({ _tag: "ReleaseRejected", reason: "Signature" })
    )

    const withJob = (name: string) => ({
      ...manifest,
      profile: "background",
      surfaces: ["web", "api", "worker"],
      capabilities: { ...manifest.capabilities, required: ["entries.read", "jobs.run"] },
      jobs: [{ name, version: 1, input: {}, output: {}, timeout: 1000, attempts: 1, concurrency: 1 }]
    } as const)

    yield* signRelease(withJob("journal.export"), image, 1, 2, key)
    yield* signRelease(withJob("report.generate"), image, 1, 2, key).pipe(
      expectFailure({ _tag: "HostUsage", message: "Invalid application manifest, image digest or schema range." })
    )

    const origin = "https://media.example.org"
    const declared = yield* signRelease({ ...manifest, outbound: [origin] }, image, 1, 2, key)
    assert.deepStrictEqual((yield* verify(declared.signed)).release.manifest.outbound, [origin])
    for (
      const outbound of [[origin, origin], ["http://example.org"], [origin + "/path"], ["https://user@example.org"]]
    ) {
      yield* signRelease({ ...manifest, outbound }, image, 1, 2, key).pipe(
        expectFailure({ _tag: "HostUsage", message: "Invalid application manifest." })
      )
    }

    for (const descriptor of [
      signed.descriptor.replace("entries.read", "entries.delete"),
      signed.descriptor.replace("author", "other")
    ]) {
      assert.strictEqual((yield* Effect.flip(verify({ ...signed, descriptor }))).reason, "Signature")
    }
    for (const invalid of ["ghcr.io/author/journal:latest", image.replace("ghcr.io", "127.0.0.1")]) {
      yield* signRelease(manifest, invalid, 1, 2, key).pipe(
        expectFailure({ _tag: "HostUsage", message: "Invalid application manifest, image digest or schema range." })
      )
    }
  }))

// The bundled catalog holds Tide 0.1.0-beta.2, which still declares `tools`. When a re-signed Tide release replaces
// it, expect `catalog` to succeed and `offered` to list Tide.
it.effect("starts the agent without a Tide offer while the bundled catalog does not verify", () =>
  Effect.gen(function*() {
    yield* catalog(tideCatalog).pipe(expectFailure({ _tag: "ReleaseRejected", reason: "Version" }))

    assert.deepStrictEqual(yield* offered(tideCatalog), [])
  }).pipe(Effect.provide(NodeServices.layer)))
