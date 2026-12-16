/**
 * Resolve public release assets only from an enrolled repository. Trust the installed signer.
 * @stability unstable
 * @since 0.0.1
 */
import { type Release, SignedRelease, verify } from "@envoyos/applications/Release"
import type { UpdatePolicy } from "@envoyos/protocol/Updates"
import { platformVersion } from "@envoyos/protocol/Version"
import { Effect, Schema } from "effect"
import { compareVersions, Version } from "../distribution/Manifest.ts"

type Mode = typeof UpdatePolicy.Type["mode"]

/** @internal */
export function compatible(release: Release, version = platformVersion) {
  const range = release.platform
  if (!range) return true
  return Schema.is(Version)(range.minimum) && compareVersions(version, range.minimum) >= 0 &&
    (range.maximum === undefined || Schema.is(Version)(range.maximum) && compareVersions(version, range.maximum) <= 0)
}

/** @internal */
export function permits(mode: Mode, current: string, version: string) {
  if (!Schema.is(Version)(current) || !Schema.is(Version)(version) || compareVersions(version, current) <= 0) {
    return false
  }
  if (mode === "beta") return true
  if (mode === "manual" || mode === "pinned" || version.includes("-")) return false
  return mode === "stable" || version.split(".").slice(0, 2).join(".") === current.split(".").slice(0, 2).join(".")
}

/** @internal */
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

const fetchAsset = Effect.fnUntraced(function*(url: string, limit: number, asset = false) {
  const response = yield* Effect.tryPromise((signal) => fetch(url, {
    headers: { Accept: asset ? "application/octet-stream" : "application/vnd.github+json" },
    redirect: "manual",
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)])
  }))
  if (asset && response.status === 302) {
    const next = URL.parse(response.headers.get("location") ?? "")
    if (next?.origin !== "https://release-assets.githubusercontent.com" || next.username || next.password) {
      return yield* Effect.fail("Unexpected asset destination.")
    }
    return yield* read(next.href, limit)
  }
  return yield* body(response, limit)
})
const read = Effect.fnUntraced(function*(url: string, limit: number) {
  return yield* body(
    yield* Effect.tryPromise((signal) =>
      fetch(url, { redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) })
    ),
    limit
  )
})
const body = Effect.fnUntraced(function*(response: Response, limit: number) {
  if (!response.ok || !response.body) return yield* Effect.fail("Release service unavailable.")
  const reader = response.body.getReader()
  const chunks = []
  let size = 0
  while (true) {
    const chunk = yield* Effect.tryPromise(() => reader.read())
    if (chunk.done) break
    size += chunk.value.length
    if (size > limit) {
      yield* Effect.tryPromise(() => reader.cancel())
      return yield* Effect.fail("Release response too large.")
    }
    chunks.push(chunk.value)
  }
  return Buffer.concat(chunks).toString("utf8")
})

/** @internal */
export const authenticate = Effect.fnUntraced(
  function*(source: string, slug: string, publisher: string, version: string) {
    const signed = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(SignedRelease))(source, {
      onExcessProperty: "error"
    })
    const verified = yield* verify(signed)
    if (
      verified.publisher !== publisher || verified.release.manifest.id !== slug || verified.release.version !== version
    ) {
      return yield* Effect.fail("Publisher, app or release tag changed.")
    }
    return verified
  }
)

/** @internal */
export const latest = Effect.fnUntraced(
  function*(repository: string, slug: string, publisher: string, current: string, mode: Mode) {
    const base = "https://api.github.com/repos/" + repository + "/releases"
    const entries = yield* Schema.decodeUnknownEffect(listings)(yield* fetchAsset(base + "?per_page=30", 2000000))
    if (!Schema.is(Version)(current)) return yield* Effect.fail("Unsupported release version.")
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
