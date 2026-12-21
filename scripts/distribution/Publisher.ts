/**
 * Bind the bootstrap installer and standalone CLI to the same publisher.
 * @stability unstable
 * @since 0.0.1
 */
import { Version } from "@envoyos/host/Manifest"
import { Config, Effect, FileSystem, Schema } from "effect"
import { createPublicKey } from "node:crypto"

/** @internal */
export const publisher = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const version = yield* Config.NonEmptyString("VERSION")
  const repository = yield* Config.NonEmptyString("GITHUB_REPOSITORY")
  const key = yield* Config.NonEmptyString("RELEASE_PUBLIC_KEY")
  if (!Schema.is(Version)(version) || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    return yield* Effect.fail("Invalid release version or repository.")
  }

  const pem = yield* Effect.try({
    try: () => {
      if (!key.trim().startsWith("-----BEGIN PUBLIC KEY-----")) throw new Error()
      const publicKey = createPublicKey(key)
      if (publicKey.asymmetricKeyType !== "ed25519") throw new Error()
      return publicKey.export({ type: "spki", format: "pem" }).toString()
    },
    catch: () => "RELEASE_PUBLIC_KEY must be an Ed25519 public PEM."
  })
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
