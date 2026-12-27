/**
 * Resolve public release assets only from an enrolled repository. Trust the installed signer.
 * @stability unstable
 * @since 0.0.1
 */
import { type Release, SignedRelease, verify } from "@envoyos/applications/Release"
import type { UpdatePolicy } from "@envoyos/protocol/Updates"
import { platformVersion } from "@envoyos/protocol/Version"
import { Effect, Option, Schema } from "effect"
import { HttpClient, type HttpClientResponse } from "effect/http"

import { ReleaseRejected, RemoteUnavailable } from "./HostError.ts"
import { compareVersions, Version } from "./Manifest.ts"
import { boundedBody } from "./RemoteBody.ts"

type Mode = typeof UpdatePolicy.Type["mode"]

/**
 * Whether a release supports this platform version.
 * @internal
 */
export function compatible(release: Release, version = platformVersion) {
  const range = release.platform
  if (!range) return true
  return Schema.is(Version)(range.minimum) && compareVersions(version, range.minimum) >= 0 &&
    (range.maximum === undefined || Schema.is(Version)(range.maximum) && compareVersions(version, range.maximum) <= 0)
}

/**
 * Whether the update mode allows moving from the current version to another.
 * @internal
 */
export function permits(mode: Mode, current: string, version: string) {
  if (!Schema.is(Version)(current) || !Schema.is(Version)(version) || compareVersions(version, current) <= 0) {
    return false
  }
  if (mode === "beta") return true
  if (mode === "manual" || mode === "pinned" || version.includes("-")) return false
  return mode === "stable" || version.split(".").slice(0, 2).join(".") === current.split(".").slice(0, 2).join(".")
}

/**
 * Whether the time falls in the policy's maintenance hour.
 * @internal
 */
export function inWindow(policy: Pick<typeof UpdatePolicy.Type, "zone" | "hour">, now: number) {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: policy.zone, hour: "2-digit", hourCycle: "h23" }).format(now)
  ) === policy.hour
}

const listings = Schema.fromJsonString(Schema.Array(Schema.Struct({
  tag_name: Schema.String,
  draft: Schema.Boolean,
  assets: Schema.Array(Schema.Struct({ name: Schema.String, id: Schema.Int }))
})))

// The response headers and the body each get 15 seconds. An asset redirect starts a second request with its own.
const within = (url: string, message: string) => <A, E, R>(self: Effect.Effect<A, E, R>) =>
  self.pipe(
    Effect.timeout("15 seconds"),
    Effect.mapError(() => new RemoteUnavailable({ message, url }))
  )

const body = Effect.fnUntraced(function*(url: string, response: HttpClientResponse.HttpClientResponse, limit: number) {
  if (response.status < 200 || response.status >= 300) {
    return yield* new RemoteUnavailable({ message: "Release service unavailable.", url, status: response.status })
  }

  const bytes = yield* boundedBody(response, limit).pipe(within(url, "The release download was interrupted."))
  if (Option.isNone(bytes)) return yield* new RemoteUnavailable({ message: "Release response too large.", url })

  return bytes.value.toString("utf8")
})

const read = Effect.fnUntraced(function*(url: string, limit: number) {
  const response = yield* HttpClient.get(url).pipe(within(url, "Release service unavailable."))

  return yield* body(url, response, limit)
})

// GitHub serves an asset by redirecting to its download host. The client never follows redirects, so the asset
// request sees the redirect and checks its destination.
const fetchAsset = Effect.fnUntraced(function*(url: string, limit: number, asset = false) {
  const response = yield* HttpClient.get(url, {
    headers: {
      Accept: asset ? "application/octet-stream" : "application/vnd.github+json",
      // GitHub's API answers 403 to a request without one, and the client adds none.
      "User-Agent": "envoyos"
    }
  }).pipe(within(url, "Release service unavailable."))
  if (asset && response.status === 302) {
    const next = URL.parse(response.headers.location ?? "")
    if (next?.origin !== "https://release-assets.githubusercontent.com" || next.username || next.password) {
      return yield* new RemoteUnavailable({ message: "Unexpected asset destination.", url, status: response.status })
    }

    return yield* read(next.href, limit)
  }

  return yield* body(url, response, limit)
})

/**
 * Decode a signed release and check its app, publisher and version.
 * @internal
 */
export const authenticate = Effect.fnUntraced(
  function*(source: string, slug: string, publisher: string, version: string) {
    const signed = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(SignedRelease))(source, {
      onExcessProperty: "error"
    }).pipe(
      Effect.mapError(() =>
        new ReleaseRejected({ message: "The release descriptor is malformed.", reason: "Signature" })
      )
    )
    const verified = yield* verify(signed).pipe(
      Effect.mapError((error) =>
        error.reason === "Incompatible"
          ? new ReleaseRejected({ message: "The release is not compatible with this host.", reason: "Version" })
          : new ReleaseRejected({ message: "The release signature does not verify.", reason: "Signature" })
      )
    )
    if (
      verified.publisher !== publisher || verified.release.manifest.id !== slug || verified.release.version !== version
    ) {
      return yield* new ReleaseRejected({ message: "Publisher, app or release tag changed.", reason: "Mismatch" })
    }
    return verified
  }
)

/**
 * The newest permitted signed release in a GitHub repository.
 * @internal
 */
export const latest = Effect.fnUntraced(
  function*(repository: string, slug: string, publisher: string, current: string, mode: Mode) {
    const base = "https://api.github.com/repos/" + repository + "/releases"
    const url = base + "?per_page=30"
    const entries = yield* Schema.decodeUnknownEffect(listings)(yield* fetchAsset(url, 2000000)).pipe(
      Effect.mapError(() => new RemoteUnavailable({ message: "The release feed returned an unexpected listing.", url }))
    )
    if (!Schema.is(Version)(current)) {
      return yield* new ReleaseRejected({ message: "Unsupported release version.", reason: "Version" })
    }
    const choices = entries.flatMap((entry) => {
      const version = entry.tag_name.replace(/^v/, "")
      const file = entry.assets.find((item) => item.name === "release.json")
      if (!file || entry.draft || !Schema.is(Version)(version) || compareVersions(version, current) <= 0) return []
      if (mode !== "manual" && mode !== "pinned" && !permits(mode, current, version)) return []
      return [{ version, id: file.id }]
    }).sort((a, b) => compareVersions(b.version, a.version))
    const choice = choices[0]
    if (!choice) return
    const source = yield* fetchAsset(base + "/assets/" + choice.id, 150000, true)
    return { source, ...yield* authenticate(source, slug, publisher, choice.version) }
  }
)
