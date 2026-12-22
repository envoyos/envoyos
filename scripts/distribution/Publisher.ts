/**
 * Bind the bootstrap installer and standalone CLI to the same publisher, and load the release signing key once for every
 * signing step.
 * @stability unstable
 * @since 0.0.1
 */
import { Version } from "@envoyos/host/Manifest"
import { Config, Data, Effect, FileSystem, Redacted, Schema } from "effect"
import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto"

/**
 * A release step refused to sign or publish: a key or signature is unusable (`Signature`), two inputs that must agree
 * do not (`Mismatch`), a required input is absent (`Missing`), the release does not advance its published history
 * (`Order`), or a setting is malformed (`Input`).
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ReleaseRejected extends Data.TaggedError("ReleaseRejected")<{
  readonly reason: "Signature" | "Mismatch" | "Missing" | "Order" | "Input"
  readonly message: string
}> {}

/**
 * The `RELEASE_PUBLIC_KEY` Ed25519 key as SPKI PEM.
 * @stability unstable
 * @category keys
 * @since 0.0.1
 */
export const releasePublicKey = Effect.gen(function*() {
  const key = yield* Config.NonEmptyString("RELEASE_PUBLIC_KEY")

  return yield* Effect.try({
    try: () => {
      if (!key.trim().startsWith("-----BEGIN PUBLIC KEY-----")) throw new Error()
      const publicKey = createPublicKey(key)
      if (publicKey.asymmetricKeyType !== "ed25519") throw new Error()
      return publicKey.export({ type: "spki", format: "pem" }).toString()
    },
    catch: () =>
      new ReleaseRejected({ reason: "Signature", message: "RELEASE_PUBLIC_KEY must be an Ed25519 public PEM." })
  })
})

/**
 * The `RELEASE_SIGNING_KEY` Ed25519 key, checked against `RELEASE_PUBLIC_KEY`, and the public PEM it signs for.
 * @stability unstable
 * @category keys
 * @since 0.0.1
 */
export const releaseSigner: Effect.Effect<
  { readonly key: KeyObject; readonly pem: string },
  ReleaseRejected | Config.ConfigError
> = Effect.gen(function*() {
  const pem = yield* releasePublicKey
  const secret = yield* Config.Redacted("RELEASE_SIGNING_KEY")
  const key = yield* Effect.try({
    try: () => createPrivateKey(Redacted.value(secret)),
    catch: () => new ReleaseRejected({ reason: "Signature", message: "RELEASE_SIGNING_KEY is not a private key PEM." })
  })

  if (key.asymmetricKeyType !== "ed25519") {
    return yield* new ReleaseRejected({ reason: "Signature", message: "RELEASE_SIGNING_KEY must be an Ed25519 key." })
  }
  if (createPublicKey(key).export({ type: "spki", format: "pem" }).toString() !== pem) {
    return yield* new ReleaseRejected({
      reason: "Mismatch",
      message: "RELEASE_SIGNING_KEY does not match RELEASE_PUBLIC_KEY."
    })
  }

  return { key, pem }
})

/**
 * Replaces each `${ROLE_IMAGE…}` placeholder with the release image for that role. Fails if any placeholder is left, so
 * a renamed role never ships unresolved in a signed file.
 * @stability unstable
 * @category publishing
 * @since 0.0.1
 */
export function fillImages(template: string, images: Readonly<Record<string, string>>) {
  const filled = template.replace(
    /\$\{([A-Z_]+)_IMAGE(?::[^}]*)?\}/g,
    (placeholder, role: string) => images[role.toLowerCase()] ?? placeholder
  )
  const left = filled.match(/\$\{[A-Z_]+_IMAGE[:}]/)

  return left
    ? Effect.fail(
      new ReleaseRejected({ reason: "Mismatch", message: "The release names no image for " + left[0] + "." })
    )
    : Effect.succeed(filled)
}

/**
 * The release version, repository, public key and installer script that every signing step shares.
 * @internal
 */
export const publisher = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const version = yield* Config.NonEmptyString("VERSION")
  const repository = yield* Config.NonEmptyString("GITHUB_REPOSITORY")
  if (!Schema.is(Version)(version) || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    return yield* new ReleaseRejected({
      reason: "Input",
      message: "VERSION must be a release version and GITHUB_REPOSITORY an owner/name pair."
    })
  }

  const pem = yield* releasePublicKey
  const script = yield* fs.readFileString("scripts/distribution/Installer.sh")
  const installer = script.replace("@PUBLIC_KEY@", pem.trim()).replace("@REPOSITORY@", repository)
    .replace("@VERSION@", version)

  return {
    version,
    repository,
    pem,
    installer,
    feed: "https://github.com/" + repository + "/releases/download/channels"
  }
})
