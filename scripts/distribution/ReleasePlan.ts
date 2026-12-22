/**
 * Validate the reviewed Changesets version against every published channel.
 * @stability unstable
 * @since 0.0.1
 */
import { channelOf, compareVersions } from "@envoyos/host/Manifest"
import { Option, Schema } from "effect"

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
  const channel = channelOf(version)
  if (Option.isNone(channel)) throw new Error("Invalid platform version")

  const published = history
    .filter((release) => release.tag_name.startsWith("v") && Option.isSome(channelOf(release.tag_name.slice(1))))
    .map((release) => ({ version: release.tag_name.slice(1), notes: release.body ?? "" }))
    .sort((a, b) => compareVersions(b.version, a.version))

  const on = (name: "stable" | "beta" | "rc") => (release: { readonly version: string }) =>
    Option.contains(channelOf(release.version), name)
  const stable = published.filter(on("stable"))
  const prior = {
    stable: stable[0]?.version,
    beta: published.find(on("beta"))?.version,
    rc: published.find(on("rc"))?.version
  }

  if (published.length && compareVersions(version, published[0].version) <= 0) {
    throw new Error("Release must advance v" + published[0].version)
  }

  return { version, channel: channel.value, stable, prior }
}
