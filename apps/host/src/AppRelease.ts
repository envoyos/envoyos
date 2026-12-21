/**
 * Sign an author-built app and inspect untrusted descriptors without loading app code.
 * @stability unstable
 * @since 0.0.1
 */
import { Release, SignedRelease, signingBytes, verify } from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { toolRelease } from "@envoyos/protocol/Integrations"
import { Console, Effect, FileSystem, Schema } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto"
import { staticFiles } from "./StaticBundle.ts"

const fileLimit = 150000

/** @internal */
export const readSigned = Effect.fn("Applications.readSigned")(function*(path: string) {
  const fs = yield* FileSystem.FileSystem
  const stat = yield* fs.stat(path)
  if (stat.type !== "File" || stat.size > BigInt(fileLimit)) {
    return yield* Effect.fail("Provide a signed release file under 150 kB.")
  }
  const signed = yield* fs.readFileString(path).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(SignedRelease), { onExcessProperty: "error" })),
    Effect.mapError(() => "Invalid application release file.")
  )

  return {
    signed,
    ...yield* verify(signed).pipe(Effect.mapError((error) => "Application release rejected: " + error.reason))
  }
})

const signDescriptor = (descriptor: string, pem: string) => Effect.try({
  try: () => {
    const privateKey = createPrivateKey(pem)
    if (privateKey.asymmetricKeyType !== "ed25519") throw new Error("Wrong key type")
    return {
      descriptor,
      publicKey: createPublicKey(privateKey).export({ format: "der", type: "spki" }).toString("base64url"),
      signature: sign(null, signingBytes(descriptor), privateKey).toString("base64url")
    }
  },
  catch: () => "Provide an Ed25519 private signing key."
})

/** @internal */
export const signRelease = Effect.fn("Applications.sign")(
  function*(
    manifest: typeof Release.Type["manifest"],
    image: string,
    min: number,
    max: number,
    pem: string,
    metadata?: Pick<Release, "platform" | "notes">
  ) {
    const canonical = yield* Schema.decodeUnknownEffect(Release.fields.manifest)(manifest, {
      onExcessProperty: "error"
    }).pipe(
      Effect.mapError(() => "Invalid application manifest.")
    )
    const descriptor = JSON.stringify({
      manifest: canonical,
      manifestDigest: sha256Hex(JSON.stringify(canonical)),
      image,
      apiMajor: 1,
      schema: { min, max },
      features: manifest.profile === "static" ? ["http"] : ["postgres", "http", "sessions"],
      version: manifest.version,
      ...metadata
    })
    // Signing only accepts supported manifest fields. The issuer derives /auth/callback from the approved origin.
    yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Release), { onExcessProperty: "error" })(descriptor)
      .pipe(Effect.mapError(() => "Invalid application manifest, image digest or schema range."))

    const signed = yield* signDescriptor(descriptor, pem)
    return {
      signed,
      ...yield* verify(signed).pipe(Effect.mapError((error) => "Application release rejected: " + error.reason))
    }
  }
)

/** @internal */
export const authorCommands = [
  Command.make(
    "sign-tools",
    { file: Argument.String("file"), key: Flag.String("key"), output: Flag.String("output") },
    Effect.fnUntraced(function*({ file, key, output }) {
      const fs = yield* FileSystem.FileSystem
      const release = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(toolRelease), {
        onExcessProperty: "error"
      })(yield* fs.readFileString(file)).pipe(Effect.mapError(() => "Invalid tool descriptor."))
      const descriptor = JSON.stringify(release)
      if (Buffer.byteLength(descriptor) > 65536) return yield* Effect.fail("Reduce the source snapshot to 64 KiB.")
      const signed = yield* signDescriptor(descriptor, yield* fs.readFileString(key))
      yield* fs.writeFileString(output, JSON.stringify(signed), { flag: "wx" })
      yield* Console.log("Signed " + release.id + " v" + release.version)
    })
  ).pipe(Command.withDescription("Sign a tool-only application for owner review.")),
  Command.make(
    "keygen",
    { file: Argument.String("file") },
    Effect.fnUntraced(function*({ file }) {
      const fs = yield* FileSystem.FileSystem
      const keys = generateKeyPairSync("ed25519")
      yield* fs.writeFileString(file, keys.privateKey.export({ type: "pkcs8", format: "pem" }).toString(), {
        flag: "wx",
        mode: 0o600
      })
      yield* Console.log("Publisher fingerprint " + sha256Hex(keys.publicKey.export({ type: "spki", format: "der" })))
    })
  ).pipe(Command.withDescription("Generate a new private publisher key outside the application directory.")),
  Command.make(
    "sign",
    {
      key: Flag.String("key"),
      image: Flag.String("image"),
      output: Flag.String("output").pipe(Flag.withDefault("release.json")),
      minimum: Flag.Int("minimum").pipe(Flag.withDefault(1)),
      platform: Flag.String("platform").pipe(Flag.withDefault("")),
      through: Flag.String("through").pipe(Flag.withDefault("")),
      notes: Flag.String("notes").pipe(Flag.withDefault("")),
      maximum: Flag.Int("maximum").pipe(Flag.withDefault(1))
    },
    Effect.fnUntraced(function*({ key, image, minimum, maximum, output, platform, through, notes }) {
      const fs = yield* FileSystem.FileSystem
      const manifest = yield* fs.readFileString("dist/manifest.json").pipe(
        Effect.flatMap(
          Schema.decodeUnknownEffect(Schema.fromJsonString(Release.fields.manifest), { onExcessProperty: "error" })
        ),
        Effect.mapError(() => "Run envoyos app build in the author checkout first.")
      )
      if (!manifest.profile) return yield* Effect.fail("Declare the application profile before signing.")
      if (manifest.profile === "static") yield* staticFiles("dist/web")
      const files = manifest.profile === "static" ? [] : ["dist/server/Main.js", "dist/server/Migrate.js"]
      if (manifest.surfaces?.includes("web")) files.push("dist/web/index.html")
      for (const file of files) {
        const entry = yield* fs.stat(file).pipe(Effect.option)
        if (entry._tag === "None" || entry.value.type !== "File" || !entry.value.size) {
          return yield* Effect.fail("Missing or empty " + file + ". Run envoyos app build before signing.")
        }
      }
      if (through && !platform) return yield* Effect.fail("Supply --platform with --through.")
      const { signed, publisher, digest } = yield* signRelease(
        manifest,
        image,
        minimum,
        maximum,
        yield* fs.readFileString(key),
        {
          ...platform ? { platform: { minimum: platform, ...through ? { maximum: through } : {} } } : {},
          ...notes ? { notes } : {}
        }
      )
      const source = JSON.stringify(signed) + "\n"
      if (Buffer.byteLength(source) > fileLimit) return yield* Effect.fail("Reduce the signed release to 150 kB.")
      yield* fs.writeFileString(output, source, { flag: "wx" })
      yield* Console.log(JSON.stringify({ output, publisher, digest }, null, 2))
    })
  ).pipe(Command.withDescription("Sign a built application and immutable registry image digest.")),
  Command.make(
    "inspect",
    { file: Argument.String("file") },
    Effect.fnUntraced(function*({ file }) {
      const { publisher, release, digest } = yield* readSigned(file)
      yield* Console.log(JSON.stringify({ publisher, digest, release }, null, 2))
    })
  ).pipe(
    Command.withDescription(
      "Verify the signature and print requested permissions. Confirm the publisher independently."
    )
  )
]
