/**
 * Validate the reviewed Changesets version against every published channel.
 * @stability unstable
 * @since 0.0.1
 */
import { compareVersions, Version } from "@envoyos/host/Manifest"
import { Schema } from "effect"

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
 * Reject a reused or older version before creating any artifacts.
 * @stability unstable
 * @category planning
 * @since 0.0.1
 */
export function planRelease(history: typeof History.Type, version: string) {
  const valid = Schema.is(Version)
  if (!valid(version)) throw new Error("Invalid platform version")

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

  if (published.length && compareVersions(version, published[0].version) <= 0) {
    throw new Error("Release must advance v" + published[0].version)
  }

  return { version, channel: version.split(/[-.]/)[3] ?? "stable", stable, prior }
}
