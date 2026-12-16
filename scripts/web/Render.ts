/**
 * Prepare only selected hosts on the edge's ephemeral filesystem before Caddy accepts traffic.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { installationConfig } from "@envoyos/protocol/InstallationConfig"
import { documentFor, manifestFor } from "@envoyos/protocol/Metadata"
import { verifiedAssets } from "@envoyos/runtime/Server"
import { ConfigProvider, Effect, FileSystem } from "effect"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const config = yield* installationConfig
  let template = yield* fs.readFileString("/etc/caddy/Caddyfile")
  const marker = "/provider-origin/storage"
  if (yield* fs.exists(marker)) {
    const storage = yield* fs.readFileString(marker)
    if (storage && !/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(storage)) {
      return yield* Effect.fail("Invalid storage origin.")
    }
    template = template.replace("{$SHARE_STORAGE_ORIGIN}", storage)
  }
  const routes = [template]
  const sites = ["home", "share", "console"]
  for (const id of sites) {
    const app = config.apps[id]!
    const dir = "sites/" + id
    const manifestPath = "/assets/" + (id === "share" ? id : "app") + ".webmanifest"
    const root = "/srv/" + dir
    const { release, files } = verifiedAssets(root)
    const immutable = [...files.values()].filter((file) => file.immutable).map((file) => "/" + file.path)
    const site = "import site " + dir
    routes[0] = routes[0]!.replace(site, [site, release, ...immutable].join(" "))
    const html = yield* fs.readFileString(root + "/index.html")
    const manifest = yield* fs.readFileString(root + manifestPath)
    yield* fs.makeDirectory("/tmp/" + dir + "/assets", { recursive: true })
    yield* fs.writeFileString("/tmp/" + dir + "/index.html", documentFor(html, config, id))
    yield* fs.writeFileString("/tmp/" + dir + manifestPath, manifestFor(manifest, app))
    if (id === "home") {
      const auth = "/assets/auth.webmanifest"
      const template = yield* fs.readFileString(root + auth)
      yield* fs.writeFileString("/tmp/" + dir + auth, manifestFor(template, config.apps.auth!))
    }
  }
  if (config.developerTools) {
    routes.push(
      "http://ui." + config.domain + ":8080 {\n root * /srv/sites/uikit\n try_files {path} /index.html\n file_server\n}"
    )
  }
  yield* fs.writeFileString("/tmp/edge.caddy", routes.join("\n"))
}).pipe(Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]), NodeRuntime.runMain)
