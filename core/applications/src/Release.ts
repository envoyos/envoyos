/**
 * Authenticate exact descriptor bytes before interpreting a publisher's application declaration.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Manifest } from "@envoyos/sdk/Manifest"
import { canonical } from "@envoyos/sdk/Operations"
import { Effect, Schema } from "effect"
import { createPublicKey, verify as verifySignature } from "node:crypto"

/**
 * A lowercase hex SHA-256 digest.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const fingerprint = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))

const version = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))

// The job names the workflow registry in `@envoyos/workflows/Jobs` defines.
const platformJobs = ["report.generate", "search.repair", "image.checksum", "demo.echo"]

/**
 * App IDs and host labels an installation may never take: the reference fixtures and the hosts the edge serves itself.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const reservedNames: ReadonlyArray<string> = ["alpha", "beta", "uikit", "favicon"]

const time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/**
 * The lowercase hex SHA-256 of a manifest's canonical JSON, which a release pins as `manifestDigest`. Key order does
 * not change it.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const digestManifest = (manifest: Schema.Json) => sha256Hex(canonical(manifest))

/**
 * A publisher's release descriptor. It must match its manifest digest, profile features and reserved names.
 * `format` is the descriptor format, read before anything else. `issued` and the optional `expires` are Unix
 * milliseconds, and `expires` must come after `issued`. This platform records `expires` but does not refuse an expired
 * release yet.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Release = Schema.Struct({
  format: Schema.Literal(1),
  issued: time,
  expires: Schema.optionalKey(time),
  manifest: Manifest,
  manifestDigest: fingerprint,
  image: Schema.String.check(
    Schema.isMaxLength(512),
    Schema.isPattern(
      /^(ghcr\.io|docker\.io|registry\.gitlab\.com)\/(?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/)+[a-z0-9]+(?:[._-][a-z0-9]+)*@sha256:[a-f0-9]{64}$/
    )
  ),
  apiMajor: Schema.Literal(1),
  schema: Schema.Struct({ min: version, max: version }),
  features: Schema.Array(Schema.Literals(["postgres", "http", "sessions"])),
  version: Manifest.fields.version,
  platform: Schema.optionalKey(
    Schema.Struct({ minimum: Manifest.fields.version, maximum: Schema.optionalKey(Manifest.fields.version) })
  ),
  notes: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(2000)))
}).check(
  // A release without a profile can only describe a server, never a static utility.
  Schema.makeFilter(({ manifest }) =>
    !!manifest.profile || (
      manifest.surfaces?.includes("api") && manifest.surfaces.includes("worker") === !!manifest.jobs?.length
    ) || "Expected a server API and a worker for declared jobs"
  ),
  Schema.makeFilter(({ manifest, manifestDigest, schema, version, features, issued, expires }) =>
    manifest.version === version && digestManifest(manifest as Schema.Json) === manifestDigest &&
    (expires === undefined || expires > issued) &&
    (manifest.profile === "static"
      ? features.length === 1 && features[0] === "http" && schema.min === 1 && schema.max === 1
      : features.length === 3) &&
    schema.min <= schema.max && new Set(features).size === features.length &&
    !reservedNames.includes(manifest.id)
  ),
  // The host runs these jobs itself, so an app may not declare a job under the same name.
  Schema.makeFilter(({ manifest }) =>
    !manifest.jobs?.some((job) => platformJobs.includes(job.name)) || "Job name taken by a platform job"
  )
)

/**
 * A decoded release descriptor.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Release = typeof Release.Type

const applicationBytes = 128 * 1024

/**
 * A release descriptor with the Ed25519 public key and signature that authenticate its exact bytes.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SignedRelease = Schema.Struct({
  descriptor: Schema.String.check(Schema.isMaxLength(applicationBytes)),
  publicKey: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{59}$/)),
  signature: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{86}$/))
})

/**
 * A signed release envelope before authentication.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SignedRelease = typeof SignedRelease.Type

/**
 * A release that is malformed, carries a bad signature, uses a descriptor format this platform does not read
 * (`Unsupported`) or does not fit this platform.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ReleaseError extends Schema.TaggedError<ReleaseError>()("ReleaseError", {
  reason: Schema.Literals(["Invalid", "Signature", "Unsupported", "Incompatible"])
}) {}

/**
 * The bytes a publisher signs: a version prefix followed by the descriptor.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const signingBytes = (descriptor: string) => Buffer.from("envoyos.app.v1\0" + descriptor)

/**
 * Authenticate the common signed envelope before decoding its release type.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authenticate = Effect.fn("Release.authenticate")(function*(signed: SignedRelease, limit = 64 * 1024) {
  const { descriptor, publicKey, signature } = yield* Schema.decodeUnknownEffect(SignedRelease)(signed, {
    onExcessProperty: "error"
  })
    .pipe(Effect.mapError(() => new ReleaseError({ reason: "Invalid" })))
  if (Buffer.byteLength(descriptor) > limit) return yield* new ReleaseError({ reason: "Invalid" })

  const bytes = Buffer.from(publicKey, "base64url")
  const valid = yield* Effect.try({
    try: () => {
      const key = createPublicKey({ key: bytes, type: "spki", format: "der" })
      const signatureBytes = Buffer.from(signature, "base64url")

      return key.asymmetricKeyType === "ed25519" &&
        key.export({ type: "spki", format: "der" }).toString("base64url") === publicKey &&
        signatureBytes.toString("base64url") === signature &&
        verifySignature(null, signingBytes(descriptor), key, signatureBytes)
    },
    catch: () => new ReleaseError({ reason: "Signature" })
  })
  if (!valid) return yield* new ReleaseError({ reason: "Signature" })

  return { descriptor, publisher: sha256Hex(bytes), digest: sha256Hex(descriptor) }
})

const envelope = Schema.fromJsonString(Schema.Struct({ format: Schema.optionalKey(Schema.Unknown) }))

/**
 * Authenticates a signed release and decodes its descriptor. It reads `format` first, so a newer descriptor fails as
 * `Unsupported` rather than `Incompatible`. The signature covers the exact bytes, and the descriptor must hold exactly
 * the decoded release, compared as canonical JSON, so key order never matters.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const verify = Effect.fn("Release.verify")(function*(signed: SignedRelease) {
  const { descriptor, publisher, digest } = yield* authenticate(signed, applicationBytes)

  const { format } = yield* Schema.decodeUnknownEffect(envelope)(descriptor).pipe(
    Effect.mapError(() => new ReleaseError({ reason: "Invalid" }))
  )
  if (format !== 1) return yield* new ReleaseError({ reason: "Unsupported" })

  const release = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Release))(descriptor, {
    onExcessProperty: "error"
  })
    .pipe(Effect.mapError(() => new ReleaseError({ reason: "Incompatible" })))
  if (canonical(release as Schema.Json) !== canonical(JSON.parse(descriptor))) {
    return yield* new ReleaseError({ reason: "Invalid" })
  }

  return { release, publisher, digest }
})
