/**
 * Prepare only selected hosts on the edge's ephemeral filesystem before Caddy accepts traffic.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { registeredProducts } from "@envoyos/protocol/Application"
import { deploymentProvider, installationConfig } from "@envoyos/protocol/InstallationConfig"
import { documentFor, manifestFor } from "@envoyos/protocol/Metadata"
import { ConfigProvider, Effect, FileSystem } from "effect"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const config = yield* installationConfig
  const routes = [yield* fs.readFileString("/etc/caddy/Caddyfile")]
  const sites = [
    "home",
    "auth",
    "share",
    "console",
    ...registeredProducts.filter((p) => config.apps[p.id] && p.capabilities?.includes("web")).map((p) => p.id)
  ]
  for (const id of sites) {
    const app = config.apps[id]!
    const dir = id === "auth"
      ? "sites/home"
      : ["home", "console", "share"].includes(id)
      ? "sites/" + id
      : "products/" + id
    const page = id === "auth" ? "/auth.html" : "/index.html"
    const manifestPath = "/assets/" + (id === "auth" || id === "share" ? id : "app") + ".webmanifest"
    const root = "/srv/" + dir
    const html = yield* fs.readFileString(root + page)
    const manifest = yield* fs.readFileString(root + manifestPath)
    yield* fs.makeDirectory("/tmp/" + dir + "/assets", { recursive: true })
    yield* fs.writeFileString("/tmp/" + dir + page, documentFor(html, config, id))
    yield* fs.writeFileString("/tmp/" + dir + manifestPath, manifestFor(manifest, app))
    if (dir.startsWith("products/")) {
      routes.push("http://" + new URL(app.origin).hostname + ":8080 {\n import site " + dir + "\n}")
    }
  }
  if (config.developerTools) {
    routes.push(
      "http://ui." + config.domain + ":8080 {\n root * /srv/sites/uikit\n try_files {path} /index.html\n file_server\n}"
    )
  }
  yield* fs.writeFileString("/tmp/edge.caddy", routes.join("\n"))
}).pipe(Effect.provide([NodeServices.layer, ConfigProvider.layer(deploymentProvider())]), NodeRuntime.runMain)
