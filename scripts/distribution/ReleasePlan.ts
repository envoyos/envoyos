/**
 * Use an operator-selected base version with monotonically increasing prereleases.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { compareVersions, type Release, Version } from "./Manifest.ts"

/**
 * Minimal GitHub release fields required to rebuild the published changelog.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const History = Schema.fromJsonString(Schema.Array(Schema.Struct({
  tag_name: Schema.String,
  body: Schema.NullOr(Schema.String)
})))

/**
 * Count prereleases separately per base version and channel. Publishing must
 * advance every stream, even when the most recent release was a preview.
 * @stability unstable
 * @category planning
 * @since 0.0.1
 */
export function planRelease(history: typeof History.Type, channel: Release["channel"], base: string) {
  const valid = Schema.is(Version)
  if (!valid(base) || base.includes("-")) throw new Error("Expected a base version like 0.0.1")

  const published = history
    .filter((release) => release.tag_name.startsWith("v") && valid(release.tag_name.slice(1)))
    .map((release) => ({ version: release.tag_name.slice(1), notes: release.body ?? "" }))
    .sort((a, b) => compareVersions(b.version, a.version))

  const stable = published.filter((release) => !release.version.includes("-"))
  const prior = {
    stable: stable[0]?.version,
    beta: published.find((release) => release.version.includes("-beta."))?.version,
    rc: published.find((release) => release.version.includes("-rc."))?.version
  }

  const prefix = base + "-" + channel + "."
  const previous = prior[channel]
  const suffix = previous?.startsWith(prefix) ? Number(previous.slice(prefix.length)) + 1 : 1
  const version = channel === "stable" ? base : prefix + suffix
  if (!valid(version)) throw new Error("Release number out of range")
  if (published.length && compareVersions(version, published[0].version) <= 0) {
    throw new Error("Release must advance v" + published[0].version)
  }

  return { version, stable, prior }
}
