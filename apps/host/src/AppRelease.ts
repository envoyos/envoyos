/**
 * Sign an author-built app and inspect untrusted descriptors without loading app code.
 * @stability unstable
 * @since 0.0.1
 */
import {
  digestManifest,
  Release,
  type ReleaseError,
  SignedRelease,
  signingBytes,
  verify
} from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { ToolRelease } from "@envoyos/protocol/Integrations"
import { Clock, Console, Effect, FileSystem, Schema } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto"

import { CapacityExceeded, HostPrecondition, HostStateInvalid, HostUsage, ReleaseRejected } from "./HostError.ts"
import { staticFiles } from "./StaticBundle.ts"

const fileLimit = 150000

const rejection = {
  Invalid: "The application release is malformed or too large. Sign it again.",
  Signature: "The application release signature does not verify. Check the publisher and the file.",
  Unsupported: "The application release uses a newer descriptor format. Update EnvoyOS, then try again.",
  Incompatible: "The application release targets an unsupported API or schema. Use a release built for this platform."
} as const

const rejected = (error: ReleaseError) =>
  new ReleaseRejected({
    message: rejection[error.reason],
    reason: error.reason === "Incompatible" || error.reason === "Unsupported" ? "Version" : "Signature"
  })

/**
 * Read and verify a signed application release file.
 * @internal
 */
export const readSigned = Effect.fn("Applications.readSigned")(function*(path: string) {
  const fs = yield* FileSystem.FileSystem
  const stat = yield* fs.stat(path).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the signed release file.", file: path }))
  )
  if (stat.type !== "File" || stat.size > BigInt(fileLimit)) {
    return yield* new HostStateInvalid({ message: "Provide a signed release file under 150 kB.", file: path })
  }
  const signed = yield* fs.readFileString(path).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(SignedRelease), { onExcessProperty: "error" })),
    Effect.mapError(() => new HostStateInvalid({ message: "Invalid application release file.", file: path }))
  )

  return {
    signed,
    ...yield* verify(signed).pipe(Effect.mapError(rejected))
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
  catch: () => new HostUsage({ message: "Provide an Ed25519 private signing key." })
})

/**
 * Sign an application release with a publisher key.
 * @internal
 */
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
      Effect.mapError(() => new HostUsage({ message: "Invalid application manifest." }))
    )
    const descriptor = JSON.stringify({
      format: 1,
      issued: yield* Clock.currentTimeMillis,
      manifest: canonical,
      manifestDigest: digestManifest(canonical as Schema.Json),
      image,
      apiMajor: 1,
      schema: { min, max },
      features: manifest.profile === "static" ? ["http"] : ["postgres", "http", "sessions"],
      version: manifest.version,
      ...metadata
    })
    // Signing only accepts supported manifest fields. The issuer derives /auth/callback from the approved origin.
    yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Release), { onExcessProperty: "error" })(descriptor)
      .pipe(
        Effect.mapError(() => new HostUsage({ message: "Invalid application manifest, image digest or schema range." }))
      )

    const signed = yield* signDescriptor(descriptor, pem)
    return {
      signed,
      ...yield* verify(signed).pipe(Effect.mapError(rejected))
    }
  }
)

const readKey = (fs: FileSystem.FileSystem, key: string) =>
  fs.readFileString(key).pipe(
    Effect.mapError(() => new HostUsage({ message: "Cannot read the publisher key file " + key + "." }))
  )

// Every output is created with `wx`, so an existing file fails here instead of being replaced.
const writeNew = (fs: FileSystem.FileSystem, file: string, text: string, mode?: number) =>
  fs.writeFileString(file, text, { flag: "wx", ...(mode === undefined ? {} : { mode }) }).pipe(
    Effect.mapError(() =>
      new HostUsage({ message: "Cannot create " + file + ". Choose a new file in a writable directory." })
    )
  )

/**
 * Commands for publishers who sign tool releases.
 * @internal
 */
export const authorCommands = [
  Command.make(
    "sign-tools",
    { file: Argument.String("file"), key: Flag.String("key"), output: Flag.String("output") },
    Effect.fnUntraced(function*({ file, key, output }) {
      const fs = yield* FileSystem.FileSystem
      const release = yield* fs.readFileString(file).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(ToolRelease), { onExcessProperty: "error" })),
        Effect.mapError(() => new HostStateInvalid({ message: "Invalid tool descriptor.", file }))
      )
      const descriptor = JSON.stringify(release)
      const bytes = Buffer.byteLength(descriptor)
      if (bytes > 65536) {
        return yield* new CapacityExceeded({
          message: "Reduce the source snapshot to 64 KiB.",
          required: bytes,
          available: 65536
        })
      }
      const signed = yield* signDescriptor(descriptor, yield* readKey(fs, key))
      yield* writeNew(fs, output, JSON.stringify(signed))
      yield* Console.log("Signed " + release.id + " v" + release.version)
    })
  ).pipe(Command.withDescription("Sign a tool-only application for owner review.")),
  Command.make(
    "keygen",
    { file: Argument.String("file") },
    Effect.fnUntraced(function*({ file }) {
      const fs = yield* FileSystem.FileSystem
      const keys = generateKeyPairSync("ed25519")
      yield* writeNew(fs, file, keys.privateKey.export({ type: "pkcs8", format: "pem" }).toString(), 0o600)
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
        Effect.mapError(() =>
          new HostPrecondition({
            message: "Run envoyos app build in the author checkout first.",
            next: "Run envoyos app build."
          })
        )
      )
      if (!manifest.profile) {
        return yield* new HostPrecondition({
          message: "Declare the application profile before signing.",
          next: "Set profile in the application manifest."
        })
      }
      if (manifest.profile === "static") yield* staticFiles("dist/web")
      const files = manifest.profile === "static" ? [] : ["dist/server/Main.js", "dist/server/Migrate.js"]
      if (manifest.surfaces?.includes("web")) files.push("dist/web/index.html")
      for (const file of files) {
        const entry = yield* fs.stat(file).pipe(Effect.option)
        if (entry._tag === "None" || entry.value.type !== "File" || !entry.value.size) {
          return yield* new HostPrecondition({
            message: "Missing or empty " + file + ". Run envoyos app build before signing.",
            next: "Run envoyos app build."
          })
        }
      }
      if (through && !platform) return yield* new HostUsage({ message: "Supply --platform with --through." })
      const { signed, publisher, digest } = yield* signRelease(
        manifest,
        image,
        minimum,
        maximum,
        yield* readKey(fs, key),
        {
          ...platform ? { platform: { minimum: platform, ...through ? { maximum: through } : {} } } : {},
          ...notes ? { notes } : {}
        }
      )
      const source = JSON.stringify(signed) + "\n"
      const bytes = Buffer.byteLength(source)
      if (bytes > fileLimit) {
        return yield* new CapacityExceeded({
          message: "Reduce the signed release to 150 kB.",
          required: bytes,
          available: fileLimit
        })
      }
      yield* writeNew(fs, output, source)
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
