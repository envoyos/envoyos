/**
 * The Tide release the host offers: the newest one its publisher released, or the one bundled with the agent when no
 * newer one is known.
 * @stability unstable
 * @since 0.0.1
 */
import type { Release } from "@envoyos/applications/Release"
import type { CatalogApp } from "@envoyos/protocol/Agent"
import { Effect, FileSystem, Option } from "effect"

import { readSigned } from "./AppRelease.ts"
import { tidePublisher } from "./AppSettings.ts"
import { compatible, latest } from "./Feed.ts"
import { HostStateInvalid, ReleaseRejected } from "./HostError.ts"
import { compareVersions } from "./Manifest.ts"
import { writeText } from "./StateFile.ts"

/**
 * Where the catalog reads its releases, and the one publisher it trusts.
 * @internal
 */
export interface CatalogSource {
  /** The release in the agent image. */
  readonly bundled: string
  /** The newer release the agent found, in the installation directory. */
  readonly newer: string
  readonly publisher: string
}

const tide: CatalogSource = { bundled: "/opt/tide.json", newer: "catalog.json", publisher: tidePublisher }

// The host makes generated secrets and extension origins itself. Any other required setting, and any link to another
// app, needs an answer only the owner has.
const needsAnswer = ({ settings = [], uses = [] }: Release["manifest"]) =>
  uses.length > 0 ||
  settings.some((field) => field.required && !field.generated && field.kind !== "extension-origin")

const read = Effect.fnUntraced(function*(file: string, trusted: string) {
  const { release, publisher, digest } = yield* readSigned(file)
  if (release.manifest.id !== "tide" || publisher !== trusted) {
    return yield* new ReleaseRejected({
      message: "The Tide catalog release is not signed by the Tide publisher.",
      reason: "Catalog"
    })
  }

  return { file, release, publisher, digest }
})

/**
 * The verified release the catalog offers, and the file that holds it.
 * @internal
 */
export const offeredRelease = Effect.fn("Applications.offeredRelease")(function*(source: CatalogSource = tide) {
  const bundled = yield* read(source.bundled, source.publisher)
  // The found release is only a copy of a public one: a missing or damaged file is found again, so it is no error. A
  // platform upgrade can bundle a newer release than the one found before it.
  const newer = yield* read(source.newer, source.publisher).pipe(Effect.option)

  return Option.isSome(newer) && compatible(newer.value.release) &&
      compareVersions(newer.value.release.version, bundled.release.version) > 0
    ? newer.value
    : bundled
})

/**
 * Look for a newer Tide release and keep it for {@link offeredRelease}. While the bundled release is a prerelease, a
 * newer prerelease counts too. A release this platform can't run, or one its publisher withdrew, is not kept.
 * @internal
 */
export const refreshCatalog = Effect.fn("Applications.refreshCatalog")(function*(source: CatalogSource = tide) {
  const fs = yield* FileSystem.FileSystem
  const { version } = (yield* read(source.bundled, source.publisher)).release
  const next = yield* latest(
    "envoyos/tide",
    "tide",
    source.publisher,
    version,
    version.includes("-") ? "beta" : "stable"
  )
  if (next && compatible(next.release)) return yield* writeText(source.newer, next.source)

  yield* fs.remove(source.newer, { force: true }).pipe(
    Effect.mapError(() =>
      new HostStateInvalid({ message: "Cannot update the catalog in the installation directory.", file: source.newer })
    )
  )
})

/**
 * The catalog row for an offered release. It carries `install` when the owner has nothing to fill in or choose.
 * @internal
 */
export const catalogApp = (
  { release: { manifest }, publisher, digest }: Effect.Success<ReturnType<typeof offeredRelease>>
): typeof CatalogApp.Type => ({
  slug: manifest.id,
  name: manifest.name,
  description: manifest.description,
  version: manifest.version,
  publisher,
  ...manifest.database && !needsAnswer(manifest) && { install: { digest, ...manifest.capabilities } }
})

/**
 * The catalog the agent shows. A bundled release this platform rejects is logged and left out, so the agent still
 * starts and only the Tide offer is missing.
 * @internal
 */
export const catalog = (source?: CatalogSource) =>
  offeredRelease(source).pipe(
    Effect.map((offered) => [catalogApp(offered)]),
    Effect.catch((error) =>
      Effect.logWarning("The bundled Tide release was rejected, so Tide is not offered.", error).pipe(Effect.as([]))
    )
  )
