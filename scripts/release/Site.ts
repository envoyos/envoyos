/**
 * Immutable frontend revisions and the active site pointer shared with Caddy.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { fixtureApplications } from "@envoyos/protocol/Application"
import { platformVersion } from "@envoyos/protocol/Version"
import { Effect, FileSystem, Path, Schema } from "effect"
import { createHash } from "node:crypto"

const Digest = Schema.String.check(Schema.isPattern(/^sha256:[a-f0-9]{64}$/))
const Revision = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/))
const Asset = Schema.String.check(Schema.isPattern(/^assets\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/))

const Candidate = Schema.Struct({
  revision: Revision,
  image: Digest,
  domain: Schema.String.check(Schema.isPattern(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/)),
  disabled: Schema.Array(Schema.String)
})

const decodeManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({
  ...Candidate.fields,
  version: Schema.NonEmptyString,
  routes: Schema.NonEmptyArray(Schema.Struct({
    id: Schema.String,
    host: Schema.String,
    proxy: Schema.Boolean,
    index: Digest,
    assets: Schema.NonEmptyArray(Schema.Struct({ path: Asset, digest: Digest }))
  }))
})))

const decodeBuild = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Record(
  Schema.String,
  Schema.Struct({
    file: Asset,
    css: Schema.optionalKey(Schema.Array(Asset)),
    assets: Schema.optionalKey(Schema.Array(Asset)),
    imports: Schema.optionalKey(Schema.Array(Schema.String)),
    dynamicImports: Schema.optionalKey(Schema.Array(Schema.String))
  })
)))

const routesFor = Effect.fn("Release.routesFor")(function*(candidate: typeof Candidate.Type) {
  const apps = fixtureApplications(candidate.domain)

  for (const id of candidate.disabled) {
    if (!apps.some((app) => app.id === id)) return yield* Effect.fail("Unknown disabled application " + id)
  }

  return apps.filter((app) => !candidate.disabled.includes(app.id))
})

const digest = (bytes: Uint8Array | string) => "sha256:" + createHash("sha256").update(bytes).digest("hex")

const readBuild = Effect.fn("Release.readBuild")(function*(directory: string, revision: string) {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path

  if ((yield* fs.readFileString(join(directory, "revision.txt"))).trim() !== revision) {
    return yield* Effect.fail("Wrong build revision in " + directory)
  }

  const chunks = yield* decodeBuild(yield* fs.readFileString(join(directory, ".vite/manifest.json")))
  const index = yield* fs.readFileString(join(directory, "index.html"))
  if (!chunks["index.html"] || !index.includes("/" + chunks["index.html"].file)) {
    return yield* Effect.fail("HTML does not match the Vite entry in " + directory)
  }

  const paths = new Set<string>()
  for (const chunk of Object.values(chunks)) {
    paths.add(chunk.file)
    for (const file of [...chunk.css ?? [], ...chunk.assets ?? []]) paths.add(file)
    for (const key of [...chunk.imports ?? [], ...chunk.dynamicImports ?? []]) {
      if (!Object.hasOwn(chunks, key)) return yield* Effect.fail("Missing Vite chunk " + key)
    }
  }

  const assets = yield* Effect.forEach(
    Array.from(paths).sort(),
    (path) => fs.readFile(join(directory, path)).pipe(Effect.map((bytes) => ({ path, bytes })))
  )

  return { index, assets }
})

const assetLink = (id: string) => "../../../assets/" + id

const verify = Effect.fn("Release.verify")(function*(root: string, revision: string) {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path

  const directory = join(root, "releases", yield* Schema.decodeUnknownEffect(Revision)(revision))

  const json = yield* fs.readFileString(join(directory, "manifest.json"))
  if (digest(json) !== (yield* fs.readFileString(join(directory, "manifest.sha256")))) {
    return yield* Effect.fail("Manifest digest mismatch")
  }

  const manifest = yield* decodeManifest(json)
  const routes = yield* routesFor(manifest)
  if (manifest.revision !== revision || routes.length !== manifest.routes.length) {
    return yield* Effect.fail("Wrong release")
  }

  for (const [i, route] of manifest.routes.entries()) {
    const expected = routes[i]
    if (route.id !== expected.id || route.host !== expected.host || route.proxy !== expected.proxy) {
      return yield* Effect.fail("Route mismatch for " + route.id)
    }

    const app = join(directory, route.id)
    if ((yield* fs.readLink(join(app, "assets"))) !== assetLink(route.id)) {
      return yield* Effect.fail("Unexpected asset link")
    }

    if (digest(yield* fs.readFile(join(app, "index.html"))) !== route.index) {
      return yield* Effect.fail("Invalid index for " + route.id)
    }

    for (const asset of route.assets) {
      if (digest(yield* fs.readFile(join(app, asset.path))) !== asset.digest) {
        return yield* Effect.fail("Invalid asset " + asset.path)
      }
    }
  }

  return manifest
})

// Link only complete files into the shared asset tree, even if staging is interrupted.
const publishAsset = Effect.fn("Release.publishAsset")(function*(destination: string, bytes: Uint8Array) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  if (yield* fs.exists(destination)) {
    if (digest(yield* fs.readFile(destination)) !== digest(bytes)) {
      return yield* Effect.fail("Asset collision at " + destination)
    }
    return
  }

  const temporary = yield* fs.makeTempFileScoped({ directory: path.dirname(destination), prefix: ".asset-" })
  yield* fs.writeFile(temporary, bytes)
  yield* fs.chmod(temporary, 0o444)
  yield* fs.link(temporary, destination)
}, Effect.scoped)

/**
 * Validates the selected builds and stages their assets without switching traffic. Reusing a revision requires an identical manifest.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const stage = Effect.fn("Release.stage")(
  function*(root: string, candidate: typeof Candidate.Type, builds = "fixtures/apps") {
    const fs = yield* FileSystem.FileSystem
    const { join } = yield* Path.Path

    const config = yield* Schema.decodeUnknownEffect(Candidate)(candidate)
    const enabled = yield* routesFor(config)
    const routes = yield* Effect.forEach(
      enabled,
      ({ id, host, proxy }) =>
        readBuild(join(builds, id, "dist"), config.revision).pipe(
          Effect.map((build) => ({ id, host, proxy, ...build }))
        )
    )

    if (!routes.length) return yield* Effect.fail("No frontend builds selected")

    const json = JSON.stringify(
      {
        version: platformVersion,
        ...config,
        routes: routes.map(({ id, host, proxy, index, assets }) => ({
          id,
          host,
          proxy,
          index: digest(index),
          assets: assets.map(({ path, bytes }) => ({ path, digest: digest(bytes) }))
        }))
      },
      null,
      2
    ) + "\n"

    const releases = join(root, "releases")
    const directory = join(releases, config.revision)

    if (yield* fs.exists(directory)) {
      if ((yield* fs.readFileString(join(directory, "manifest.json"))) !== json) {
        return yield* Effect.fail("Revision already used")
      }

      return yield* verify(root, config.revision)
    }

    yield* fs.makeDirectory(releases, { recursive: true })

    const pending = yield* fs.makeTempDirectoryScoped({ directory: releases, prefix: ".pending-" })
    yield* fs.chmod(pending, 0o755)

    for (const route of routes) {
      const app = join(pending, route.id)
      yield* fs.makeDirectory(app)
      yield* fs.makeDirectory(join(root, "assets", route.id), { recursive: true })
      yield* fs.symlink(assetLink(route.id), join(app, "assets"))

      for (const asset of route.assets) yield* publishAsset(join(app, asset.path), asset.bytes)
      yield* fs.writeFileString(join(app, "index.html"), route.index, { mode: 0o444 })
    }

    yield* fs.writeFileString(join(pending, "manifest.json"), json, { mode: 0o444 })
    yield* fs.writeFileString(join(pending, "manifest.sha256"), digest(json), { mode: 0o444 })

    yield* fs.rename(pending, directory)

    return yield* verify(root, config.revision)
  },
  Effect.scoped
)

/**
 * Verifies the staged files before atomically replacing the current release symlink.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const activate = Effect.fn("Release.activate")(function*(root: string, revision: string) {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path

  const manifest = yield* verify(root, revision)

  const pending = yield* fs.makeTempDirectoryScoped({ directory: root, prefix: ".next-" })
  const next = join(pending, "current")

  yield* fs.symlink(join("releases", revision), next)

  yield* fs.rename(next, join(root, "current"))

  return manifest
}, Effect.scoped)
