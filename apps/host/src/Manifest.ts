/**
 * Signed channel feeds shared by the publisher and the installation host.
 * @stability unstable
 * @since 0.0.1
 */
import { canonical } from "@envoyos/sdk/Canonical"
import { Option, Schema } from "effect"
import { createPrivateKey, createPublicKey, type KeyObject, sign, verify } from "node:crypto"

/**
 * Signed release number with optional preview channel and zero-based build number.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Version = Schema.String.check(
  Schema.isPattern(/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}(?:-(?:beta|rc)\.(?:0|[1-9]\d{0,8}))?$/)
)
const channel = Schema.Literals(["stable", "beta", "rc"])

/**
 * Update channel a release is published on.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Channel = typeof channel.Type

/**
 * The channel of a release version: `stable` without a prerelease, otherwise `beta` or `rc`. Returns `none` for
 * anything that is not a release version, such as a development or alpha build.
 * @stability unstable
 * @category parsing
 * @since 0.0.1
 */
export function channelOf(version: string): Option.Option<Channel> {
  if (!Schema.is(Version)(version)) return Option.none()

  const stage = version.split(/[-.]/)[3]

  return Option.some(stage === "beta" || stage === "rc" ? stage : "stable")
}

const image = Schema.String.check(
  Schema.isPattern(
    /^(?:ghcr\.io|(?:localhost|127\.0\.0\.1)(?::\d{1,5})?)\/(?:[a-z0-9][a-z0-9._-]*\/)*(?:web|server|maintenance|agent|collector)@sha256:[a-f0-9]{64}$/
  )
)
// Third-party images come from infrastructure/images.Dockerfile. The release binds each role to its repository.
const pinned = (repository: string) =>
  Schema.String.check(
    Schema.isPattern(new RegExp("^" + repository + "(?::[\\w.-]+)?@sha256:[a-f0-9]{64}$"))
  )
const migration = Schema.String.check(Schema.isPattern(/^\d{14}(?:\d{3})?_[a-zA-Z0-9_-]+:[a-f0-9]{64}$/))
const url = Schema.String.check(Schema.makeFilter((value) => {
  const parsed = URL.parse(value)

  if (!parsed || parsed.username || parsed.password || parsed.hash) return false

  return parsed.protocol === "https:" ||
    (parsed.protocol === "http:" && ["127.0.0.1", "localhost"].includes(parsed.hostname))
}))

const time = Schema.Int.check(Schema.isGreaterThan(0))

// `format` is read before anything else, so a descriptor of a newer format fails as unsupported, not as malformed.
// `issued` and the optional `expires` are Unix milliseconds; `expires` is recorded but not yet enforced.
const manifest = Schema.Struct({
  format: Schema.Literal(1),
  issued: time,
  expires: Schema.optionalKey(time),
  version: Version,
  revision: Schema.String.check(Schema.isPattern(/^[a-f0-9]{40}$/)),
  channel,
  images: Schema.Struct({
    server: image,
    web: image,
    maintenance: image,
    agent: image,
    collector: image,
    caddy: pinned("caddy"),
    cloudflared: pinned("cloudflare/cloudflared"),
    valkey: pinned("valkey/valkey")
  }),
  installer: Schema.Struct({ url, sha256: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)) }),
  migrations: Schema.Array(migration)
}).check(
  Schema.makeFilter((value) => Option.contains(channelOf(value.version), value.channel)),
  Schema.makeFilter(({ images }) =>
    (["server", "web", "maintenance", "agent", "collector"] as const).every((role) =>
      images[role].includes("/" + role + "@")
    )
  ),
  Schema.makeFilter(({ migrations }) =>
    migrations.length > 0 &&
    migrations.every((entry, index) => index === 0 || migrations[index - 1].split("_")[0] < entry.split("_")[0])
  ),
  Schema.makeFilter(({ issued, expires }) => expires === undefined || expires > issued)
)

const envelope = Schema.Struct({ payload: Schema.NonEmptyString, signature: Schema.NonEmptyString })
const readEnvelope = Schema.decodeSync(Schema.fromJsonString(envelope))
const readFormat = Schema.decodeSync(
  Schema.fromJsonString(Schema.Struct({ format: Schema.optionalKey(Schema.Unknown) }))
)
const readPayload = Schema.decodeSync(Schema.fromJsonString(manifest))
const readVersion = Schema.decodeSync(Version)

/**
 * One release binds the installer, images and migration history to the same revision.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Release = typeof manifest.Type

/**
 * Compare numeric components. Order beta builds before release candidates and final releases.
 * @stability unstable
 * @category ordering
 * @since 0.0.1
 */
export function compareVersions(left: string, right: string): number {
  const [a, b] = [left, right].map((value) => {
    const [major, minor, patch, stage, build] = readVersion(value).split(/[-.]/)
    const rank = stage === "beta" ? 0 : stage === "rc" ? 1 : 2

    return [Number(major), Number(minor), Number(patch), rank, Number(build ?? 0)]
  })

  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3] || a[4] - b[4]
}

/**
 * Sign the canonical JSON of the release, the exact bytes offered to the verifier. Reject unsupported manifests
 * before publication.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function encodeRelease(release: Release, privateKey: string | KeyObject): string {
  const key = typeof privateKey === "string" ? createPrivateKey(privateKey) : privateKey
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Expected an Ed25519 signing key")

  const bytes = Buffer.from(canonical(Schema.decodeSync(manifest)(release) as Schema.Json))

  return JSON.stringify({ payload: bytes.toString("base64"), signature: sign(null, bytes, key).toString("base64") })
}

/**
 * Verify against the separately provisioned Ed25519 public key before parsing any release fields. Throws
 * `Unsupported release format` for a descriptor whose `format` this host does not read.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function decodeRelease(raw: string, publicKey: string): Release {
  const payload = verifiedPayload(raw, publicKey)
  if (readFormat(payload).format !== 1) throw new Error("Unsupported release format")

  return readPayload(payload)
}

/**
 * Verify a historical release proof for its version, channel and migrations. It needs no current installer or image
 * layout, and no `format`, so releases signed before the descriptor was versioned still prove their history.
 * @internal
 */
export function releaseHistory(raw: string, publicKey: string) {
  return Schema.decodeSync(Schema.fromJsonString(Schema.Struct({
    version: Version,
    channel,
    migrations: Schema.NonEmptyArray(migration)
  })))(verifiedPayload(raw, publicKey))
}

function verifiedPayload(raw: string, publicKey: string) {
  const key = createPublicKey(publicKey)
  const { payload, signature } = readEnvelope(raw)
  const bytes = Buffer.from(payload, "base64")
  const proof = Buffer.from(signature, "base64")

  if (
    key.asymmetricKeyType !== "ed25519" || proof.toString("base64") !== signature ||
    bytes.toString("base64") !== payload || !verify(null, bytes, key, proof)
  ) throw new Error("Invalid release signature")

  return bytes.toString("utf8")
}
