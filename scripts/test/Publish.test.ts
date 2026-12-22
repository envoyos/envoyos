import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect } from "effect"
import { generateKeyPairSync } from "node:crypto"

import { releaseSigner } from "../distribution/Publisher.ts"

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
