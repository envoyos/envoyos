/**
 * Signed platform release manifests: channels, signatures, image pins and version order.
 */
import { assert, it } from "@effect/vitest"
import { Option } from "effect"
import { createPrivateKey, generateKeyPairSync, sign } from "node:crypto"

import { channelOf, compareVersions, decodeRelease, encodeRelease } from "../src/Manifest.ts"
import { signedRelease } from "./fixtures/Releases.ts"

it("parses the channel of release versions and rejects other builds", () => {
  assert.deepStrictEqual(channelOf("1.2.3"), Option.some("stable"))
  assert.deepStrictEqual(channelOf("0.1.0-beta.2"), Option.some("beta"))
  assert.deepStrictEqual(channelOf("0.1.0-rc.0"), Option.some("rc"))
  for (const version of ["0.0.2-alpha.1", "development", ""]) assert.isTrue(Option.isNone(channelOf(version)))
})

it("accepts an authenticated release and rejects image substitution or a different publisher", () => {
  const { privateKey, publicKey, release, digest } = signedRelease()
  const raw = encodeRelease(release, privateKey)
  const other = generateKeyPairSync("ed25519").publicKey.export({ format: "pem", type: "spki" }).toString()
  const changed = {
    ...release,
    images: { ...release.images, web: release.images.web.replace(digest, "b".repeat(64)) }
  }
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
  assert.throws(() =>
    encodeRelease({ ...release, images: { ...release.images, caddy: "example/caddy@sha256:" + digest } }, privateKey)
  )
  assert.throws(() => encodeRelease({ ...release, expires: release.issued }, privateKey))
})

it("refuses a release descriptor of another format before reading its fields", () => {
  const { privateKey, publicKey, release } = signedRelease()
  const key = createPrivateKey(privateKey)
  const signed = (payload: object) => {
    const bytes = Buffer.from(JSON.stringify(payload))

    return JSON.stringify({ payload: bytes.toString("base64"), signature: sign(null, bytes, key).toString("base64") })
  }
  const { format: _, ...unversioned } = release

  assert.throws(() => decodeRelease(signed({ format: 2, version: "9.0.0" }), publicKey), /Unsupported release format/)
  assert.throws(() => decodeRelease(signed(unversioned), publicKey), /Unsupported release format/)
  assert.deepStrictEqual(decodeRelease(signed(release), publicKey), release)
})

it("orders update candidates numerically across beta and final versions", () => {
  const versions = ["0.9.3", "0.10.0-beta.2", "0.10.0-beta.11", "0.10.0", "1.0.0"]

  assert.deepStrictEqual([...versions].reverse().sort(compareVersions), versions)
})
