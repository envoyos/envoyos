/**
 * Copy a pinned static bundle into the existing edge without running publisher code.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Effect, FileSystem } from "effect"

import { type Deployment, workload } from "./AppCompose.ts"
import { docker } from "./Docker.ts"
import { HostStateInvalid } from "./HostError.ts"
import { staticFiles } from "./StaticBundle.ts"

const directory = (app: Deployment) => "/tmp/" + workload(app) + "-" + sha256Hex(app.image + ":" + app.version)

/**
 * Check that a static app's files are live on the edge.
 * @internal
 */
export const staticReady = (edge: string, app: Deployment) =>
  docker([
    "exec",
    edge,
    "sh",
    "-ec",
    "test -s \"$1/index.html\" && grep -Fq \"$1\" \"$2\" && ! grep -Fq \"respond staging 503\" \"$2\"",
    "sh",
    directory(app),
    "/tmp/routes/" + workload(app) + ".caddy"
  ]).pipe(Effect.isSuccess)

/**
 * Remove a static app's files from the edge.
 * @internal
 */
export const removeStatic = (edge: string, app: Deployment) => docker(["exec", edge, "rm", "-rf", directory(app)])

/**
 * Copy a static app's files onto the edge.
 * @internal
 */
export const stageStatic = Effect.fn("Applications.stageStatic")(
  function*(edge: string, app: Deployment, pending = false) {
    const fs = yield* FileSystem.FileSystem
    const root = directory(app)
    const dir = yield* fs.makeTempDirectoryScoped().pipe(
      Effect.mapError(() =>
        new HostStateInvalid({ message: "Cannot create a temporary directory for the static bundle." })
      )
    )
    const id = yield* Effect.acquireRelease(
      docker(["create", "--network", "none", "--entrypoint", "/false", app.image]),
      (id) => docker(["rm", "-v", id]).pipe(Effect.orDie)
    )
    yield* docker(["cp", id + ":/public/.", dir])
    const content = (yield* staticFiles(dir)).map(({ path, bytes }) =>
      "printf '%s' '" + Buffer.from(bytes).toString("base64") + "' | base64 -d > " + path
    ).join("\n")
    yield* docker(
      ["exec", "-i", edge, "sh", "-es", "--", root],
      {
        input: [
          "tmp=$(mktemp -d)",
          "trap 'rm -rf \"$tmp\"' EXIT",
          "cd \"$tmp\"",
          "mkdir assets",
          content,
          "chmod 755 .",
          "rm -rf \"$1\"",
          "mv \"$tmp\" \"$1\""
        ].join("\n") + "\n"
      }
    )

    const health = JSON.stringify({ format: 1, ready: true, id: app.slug, version: app.version })
    return `http://${app.origin.slice(8)}:8080 {
  import ownership
  import security
  root * ${root}
  encode gzip
  header {
    X-Content-Type-Options nosniff
    Content-Security-Policy "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    Referrer-Policy no-referrer
  }
  handle /health {
    header Cache-Control no-store
    header Content-Type application/json
    respond \`${health}\`
  }
  ${
    pending ? "handle {\n    respond staging 503\n  }" : `handle /assets/* {
    header Cache-Control "public, max-age=31536000, immutable"
    file_server
  }
  handle {
    header Cache-Control no-cache
    try_files {path} /index.html
    file_server
  }`
  }
}
`
  },
  Effect.scoped
)
