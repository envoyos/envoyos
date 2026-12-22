import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect } from "effect"
import { generateKeyPairSync } from "node:crypto"

import { fillImages, releaseSigner } from "../distribution/Publisher.ts"

const pem = {
  privateKeyEncoding: { format: "pem", type: "pkcs8" },
  publicKeyEncoding: { format: "pem", type: "spki" }
} as const
const release = generateKeyPairSync("ed25519", pem)

const signer = (signing: string, published: string) =>
  releaseSigner.pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnvRecord({ RELEASE_SIGNING_KEY: signing, RELEASE_PUBLIC_KEY: published })
    ),
    Effect.flip
  )

it.effect("rejects a signing key that is not Ed25519 or not the published key", () =>
  Effect.gen(function*() {
    const curve = generateKeyPairSync("ec", { namedCurve: "P-256", ...pem })
    const other = generateKeyPairSync("ed25519", pem)

    const wrongType = yield* signer(curve.privateKey, release.publicKey)
    const wrongPair = yield* signer(other.privateKey, release.publicKey)

    assert.strictEqual(wrongType._tag, "ReleaseRejected")
    assert.strictEqual(wrongType._tag === "ReleaseRejected" ? wrongType.reason : undefined, "Signature")
    assert.strictEqual(wrongPair._tag === "ReleaseRejected" ? wrongPair.reason : undefined, "Mismatch")
  }))

it.effect("fills every image placeholder by role and rejects one the release does not name", () =>
  Effect.gen(function*() {
    const images = { server: "ghcr.io/o/server@sha256:" + "a".repeat(64), caddy: "caddy@sha256:" + "b".repeat(64) }

    assert.strictEqual(
      yield* fillImages("a: ${SERVER_IMAGE:?signed}\nb: ${CADDY_IMAGE:-caddy:2}\nc: ${SERVER_IMAGE}\n", images),
      "a: " + images.server + "\nb: " + images.caddy + "\nc: " + images.server + "\n"
    )

    const unresolved = yield* Effect.flip(fillImages("a: ${SERVER_IMAGE}\nb: ${RECOVERY_IMAGE}\n", images))
    assert.strictEqual(unresolved._tag, "ReleaseRejected")
    assert.strictEqual(unresolved.reason, "Mismatch")
  }))
