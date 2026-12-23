/**
 * Read the built SDK declaration in an isolated container. Local apps never enter the signed catalog.
 * @stability unstable
 * @since 0.0.1
 */
import * as ProofKey from "@envoyos/applications/ProofKey"
import { digestManifest, Release } from "@envoyos/applications/Release"
import { sha256Base64Url, sha256Hex } from "@envoyos/crypto/Digest"
import { databaseName, provision } from "@envoyos/host/AppDatabase"
import { docker, psql } from "@envoyos/host/Docker"
import { Credentials } from "@envoyos/identity/Credentials"
import { ConfigProvider, Effect, FileSystem, Layer, Redacted, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createHmac } from "node:crypto"

import { DevProcessFailed, DevSetupInvalid, DevUsage } from "./DevError.ts"
import { grantStatements, localLinks } from "./Links.ts"

const readDeclaration = `
import { readFileSync, existsSync } from "node:fs"
import { application } from "./dist/app.js"
const path = "extension/dist/manifest.json"
const key = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")).key : undefined
console.log(JSON.stringify({ application, key }))
`

const declaration = Schema.fromJsonString(Schema.Struct({
  application: Release.fields.manifest,
  key: Schema.optionalKey(Schema.NonEmptyString)
}))

function extensionOrigin(key: string) {
  const id = sha256Hex(Buffer.from(key, "base64")).slice(0, 32)
  return "chrome-extension://" + id.replace(/./g, (digit) => String.fromCharCode(97 + parseInt(digit, 16)))
}

/**
 * Builds a Docker image target, failing with the build's exit code.
 * @internal
 */
export const buildImage = Effect.fn("Dev.buildImage")(function*(
  tag: string,
  directory: string,
  file: string,
  target = "build"
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(ChildProcess.make("docker", [
    "build",
    "--target",
    target,
    "-t",
    tag,
    "-f",
    file,
    directory
  ], { stdout: "inherit", stderr: "inherit" }))

  if (code !== 0) {
    return yield* new DevProcessFailed({
      message: "Could not build " + directory + ". Check the build stage in " + file + ".",
      exitCode: code
    })
  }
})

/**
 * Builds a local SDK web app and reads its declaration from the image.
 * @internal
 */
export const discover = Effect.fn("Dev.discover")(function*(
  directory: string,
  tag: string,
  port: string,
  vault: Redacted.Redacted<string>
) {
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.realPath(directory)

  for (const file of ["Dockerfile", "app.ts", "web/index.html"]) {
    if (!(yield* fs.exists(root + "/" + file))) {
      return yield* new DevSetupInvalid({ message: "Add " + file + " to " + root + ". An SDK web app needs it." })
    }
  }

  yield* buildImage(tag, root, root + "/Dockerfile")
  const image = yield* docker(["image", "inspect", tag, "--format", "{{.Id}}"])
  const output = yield* docker([
    "run",
    "--rm",
    "--network",
    "none",
    "--read-only",
    "--entrypoint",
    "node",
    image,
    "--input-type=module",
    "-e",
    readDeclaration
  ]).pipe(
    Effect.mapError(() =>
      new DevSetupInvalid({ message: "Cannot load dist/app.js from the build stage of " + root + ". Check its build." })
    )
  )

  return yield* localApplication({ root, tag, image, port, vault }, output.split("\n").at(-1))
})

/**
 * Turns a local app's declaration into a release with stable per-checkout identity and credentials.
 * @internal
 */
export const localApplication = Effect.fnUntraced(function*(
  { root, tag, image, port, vault }: {
    root: string
    tag: string
    image: string
    port: string
    vault: Redacted.Redacted<string>
  },
  output: unknown
) {
  const { application: manifest, key } = yield* Schema.decodeUnknownEffect(declaration)(output, {
    onExcessProperty: "error"
  }).pipe(
    Effect.mapError(() =>
      new DevSetupInvalid({ message: "Invalid SDK declaration in " + root + ". Check the application in app.ts." })
    )
  )

  if (!manifest.database || !manifest.surfaces?.includes("web") || !manifest.surfaces.includes("api")) {
    return yield* new DevUsage({ message: "Use --app with a database-backed SDK web app." })
  }

  const slug = manifest.id
  const release = yield* Schema.decodeUnknownEffect(Release)({
    format: 1,
    issued: 0,
    manifest,
    manifestDigest: digestManifest(manifest as Schema.Json),
    image: "docker.io/local/" + slug + "@" + image,
    apiMajor: 1,
    version: manifest.version,
    schema: { min: 1, max: 1 },
    features: ["postgres", "http", "sessions"]
  }).pipe(
    Effect.mapError(() =>
      new DevSetupInvalid({
        message: "Cannot release " + slug + " locally. Check its version, or choose an unreserved application ID."
      })
    )
  )

  // A checkout restart must reuse the same database, role passwords and installation identity.
  const derive = (purpose: string) =>
    createHmac("sha256", Redacted.value(vault)).update("dev/" + slug + "/" + purpose).digest("hex")
  const hex = derive("installation")
  const id = [hex.slice(0, 8), hex.slice(8, 12), "4" + hex.slice(13, 16), "8" + hex.slice(17, 20), hex.slice(20, 32)]
    .join("-")
  const extension = manifest.settings?.find((setting) => setting.kind === "extension-origin")
  const origin = "https://" + slug + ".os.localhost:" + port

  return {
    slug,
    root,
    tag,
    release,
    origin,
    id,
    credential: Redacted.make(derive("credential")),
    password: Redacted.make(derive("runtime")),
    migrator: Redacted.make(derive("migration")),
    connections: manifest.database.recommended,
    extension: extension && key ? { name: extension.key, value: extensionOrigin(key) } : undefined
  }
})

/**
 * A discovered local app.
 * @internal
 */
export type LocalApp = Effect.Success<ReturnType<typeof discover>>

const sql = (project: string, database: string, query: string) =>
  psql(project + "-postgres-1", database, query, { user: "workspace" })

/**
 * The database URL of a local app's runtime role, or of its migration role.
 * @internal
 */
export function databaseUrl(app: LocalApp, migration = false) {
  const name = databaseName(app.id)
  const login = migration ? name + "_m:" + Redacted.value(app.migrator) : name + ":" + Redacted.value(app.password)
  return "postgresql://" + login + "@postgres/" + name
}

/**
 * Provisions a local app's database and roles, then runs its migrations.
 * @internal
 */
export const prepare = Effect.fn("Dev.prepare")(function*(project: string, app: LocalApp) {
  const { id, password, migrator, connections } = app
  yield* provision(
    project + "-postgres-1",
    id,
    Redacted.value(password),
    Redacted.value(migrator),
    connections,
    "workspace"
  )

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(ChildProcess.make("docker", [
    "run",
    "--rm",
    "--network",
    project + "_applications",
    "-e",
    "DATABASE_URL",
    "--entrypoint",
    "node",
    app.tag,
    "dist/server/Migrate.js"
  ], {
    env: { DATABASE_URL: Redacted.make(databaseUrl(app, true)) },
    extendEnv: true,
    stdout: "inherit",
    stderr: "inherit"
  }))

  if (code !== 0) {
    return yield* new DevProcessFailed({
      message: "Migration failed for " + app.slug + ". Check the application logs above.",
      exitCode: code
    })
  }

  yield* sql(project, databaseName(id), "REVOKE INSERT, UPDATE, DELETE ON app_migrations FROM " + databaseName(id))
})

/**
 * Registers the local apps as installations and marks other local installations unhealthy. With `linkAll`, each app
 * is also granted every use another local app offers, with the capabilities those uses need.
 * @internal
 */
export const register = Effect.fn("Dev.register")(function*(
  project: string,
  apps: ReadonlyArray<LocalApp>,
  vaultKey: Redacted.Redacted<string>,
  linkAll = false
) {
  const { links, grants } = localLinks(apps)
  // Core opens an installation's proof key to sign each decision, so an app registered without one cannot sign in.
  // It is sealed under the same development key the server runs with.
  const vault = Credentials.optionalLayer.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
      FIXTURES: "true",
      DEV_VAULT_KEY: Redacted.value(vaultKey)
    }))),
    Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer])
  )
  const proofKeys = yield* Effect.forEach(apps, (app) => ProofKey.seal(app.id, ProofKey.derive(app.credential))).pipe(
    Effect.provide(vault)
  )
  const statements = apps.map(({ id, slug, origin, release, credential }, index) => {
    const descriptor = JSON.stringify(release)
    const payload = Buffer.from(descriptor).toString("base64")
    const granted = linkAll
      ? `'${JSON.stringify(grants.get(id) ?? [])}'::jsonb`
      : "r->'manifest'->'capabilities'->'required'"
    // An unchanged release keeps the owner's grants; --link-all only adds the capabilities its links need.
    const kept = linkAll
      ? "(SELECT coalesce(jsonb_agg(g ORDER BY g), '[]') FROM (SELECT DISTINCT jsonb_array_elements_text(current.grants || excluded.grants) g) s)"
      : "current.grants"
    const next =
      `CASE WHEN current.release->'manifest' = excluded.release->'manifest' THEN ${kept} ELSE excluded.grants END`
    return `INSERT INTO core.installations AS current
(id, slug, origin, publisher, digest, release, credential, proof_key, revision, status, grants, healthy)
SELECT '${id}', '${slug}', '${origin}', 'local', '${sha256Hex(descriptor)}', r, '${
  sha256Base64Url(Redacted.value(credential))
}', '${proofKeys[index]}',
  1, 'active', ${granted}, true
FROM (SELECT convert_from(decode('${payload}', 'base64'), 'UTF8')::jsonb r) descriptor
ON CONFLICT (id) DO UPDATE SET release = excluded.release, digest = excluded.digest,
  credential = excluded.credential, proof_key = excluded.proof_key, origin = excluded.origin, healthy = true,
  grants = ${next},
  revision = current.revision + (current.release->'manifest' <> excluded.release->'manifest' OR current.origin <> excluded.origin
    OR current.grants <> ${next})::int;`
  })

  yield* sql(
    project,
    "workspace",
    `BEGIN;
UPDATE core.installations SET healthy = false WHERE publisher = 'local' AND healthy AND id NOT IN (${
  apps.map((app) => "'" + app.id + "'").join(",")
});
${statements.join("\n")}
${linkAll ? grantStatements(links) : ""}
COMMIT;`
  )
})

/**
 * Fail when a local app container is not healthy, so a failed startup is never advertised as an installation.
 * @internal
 */
export const checkStartup = Effect.fn("Dev.checkStartup")(function*(project: string, apps: ReadonlyArray<LocalApp>) {
  for (const { id, slug } of apps) {
    const container = project + "-app-" + slug + "-1"
    const health = yield* docker(["inspect", "--format", "{{.State.Health.Status}}", container]).pipe(
      Effect.orElseSucceed(() => "missing")
    )
    if (health !== "healthy") {
      yield* sql(project, "workspace", `UPDATE core.installations SET healthy = false WHERE id='${id}';`)
    }
  }
})
