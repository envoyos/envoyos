/**
 * Prepare only selected hosts on the edge's ephemeral filesystem before Caddy accepts traffic.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Address, hostsFor } from "@envoyos/protocol/Domains"
import { StorageOrigin } from "@envoyos/protocol/HostProviders"
import { installationConfig } from "@envoyos/protocol/InstallationConfig"
import { documentFor, manifestFor } from "@envoyos/protocol/Metadata"
import { verifiedAssets } from "@envoyos/runtime/Server"
import { Config, ConfigProvider, Effect, FileSystem, Option, Schema } from "effect"
import { networkInterfaces } from "node:os"

import { applyPolicies, edgePolicies, frontProxies, kitSite, type RenderedSite } from "./EdgePolicies.ts"

class EdgeConfigInvalid extends Schema.TaggedError<EdgeConfigInvalid>("@envoyos/scripts/web/EdgeConfigInvalid")(
  "EdgeConfigInvalid",
  { message: Schema.String }
) {}

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const file = "/provider-origin/domain.json"
  const active = (yield* fs.exists(file)) ?
    yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Address))(yield* fs.readFileString(file)) :
    undefined
  const config = active ?
    yield* installationConfig.pipe(
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.orElse(
          ConfigProvider.fromEnvRecord({ OS_DOMAIN: active.domain, OS_HOME_SUBDOMAIN: active.subdomain ? "home" : "" }),
          ConfigProvider.fromEnv()
        )
      )
    ) :
    yield* installationConfig
  let template = yield* fs.readFileString("/etc/caddy/Caddyfile")
  const marker = "/provider-origin/storage"
  const managed = (yield* fs.exists(marker)) ? yield* fs.readFileString(marker) : undefined
  if (managed !== undefined && !Schema.is(StorageOrigin)(managed)) {
    return yield* new EdgeConfigInvalid({ message: "The managed storage origin in " + marker + " is invalid." })
  }

  const configured = Option.getOrUndefined(yield* Config.option(Config.String("SHARE_STORAGE_ORIGIN")))
  if (configured && URL.parse(configured)?.origin !== configured) {
    return yield* new EdgeConfigInvalid({
      message: "SHARE_STORAGE_ORIGIN must be an origin, such as https://storage.example.com."
    })
  }

  const storage = managed || configured || undefined
  const home = new URL(config.origins.home).host
  template = template.replaceAll("{$DOMAIN}", config.domain).replaceAll("{$HOME_HOST}", home)
  const staged = "/provider-origin/staged.json"
  if (yield* fs.exists(staged)) {
    const next = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Address))(yield* fs.readFileString(staged))
    const [candidate, , consoleHost] = hostsFor(next)
    for (const host of [candidate, consoleHost]) {
      const site = "http://" + host + ":8080 {"
      if (template.includes(site)) {
        template = template.replace(site, site + "\n  import handoff\n  header /index.html X-EnvoyOS-Pending true")
      } else {
        template += "\n" + site +
          "\n  import ownership\n  import security\n  import handoff\n  handle {\n    respond 404\n  }\n}\n"
      }
    }
  }
  yield* fs.writeFileString("/tmp/home-host", home)
  const rendered: Array<RenderedSite> = []
  for (const id of ["home", "share", "console"] as const) {
    const app = config.apps[id]
    if (!app) return yield* new EdgeConfigInvalid({ message: "The installation has no " + id + " app settings." })

    const dir = "sites/" + id
    const manifestPath = "/assets/" + (id === "share" ? id : "app") + ".webmanifest"
    const root = "/srv/" + dir
    const { release, files } = yield* verifiedAssets(root)
    const immutable = [...files.values()].filter((file) => file.immutable).map((file) => "/" + file.path)
    const site = "import site " + dir
    template = template.replace(site, [site, release, ...immutable].join(" "))
    const manifest = yield* fs.readFileString(root + manifestPath)
    yield* fs.makeDirectory("/tmp/" + dir + "/assets", { recursive: true })
    // Every top-level document is one landing of the app, such as Home's `auth.html`. Frames stay as built.
    for (const { path } of files.values()) {
      if (!/^[\w-]+\.html$/.test(path)) continue

      const document = documentFor(yield* fs.readFileString(root + "/" + path), config, id)
      if (path === "index.html") rendered.push({ id, html: document })
      yield* fs.writeFileString("/tmp/" + dir + "/" + path, document)
    }
    yield* fs.writeFileString("/tmp/" + dir + manifestPath, manifestFor(manifest, app))
    if (id === "home") {
      const auth = "/assets/auth.webmanifest"
      const signIn = config.apps.auth
      if (!signIn) return yield* new EdgeConfigInvalid({ message: "The installation has no auth app settings." })

      const authManifest = yield* fs.readFileString(root + auth)
      yield* fs.writeFileString("/tmp/" + dir + auth, manifestFor(authManifest, signIn))
    }
  }

  const routes = [template]
  if (config.developerTools) {
    rendered.push({ id: "uikit", html: yield* fs.readFileString("/srv/sites/uikit/index.html") })
    routes.push(kitSite(config.domain))
  }

  const policies = {
    ...edgePolicies(config, rendered, storage),
    "{$FRONT_PROXIES}": frontProxies(yield* fs.readFileString("/proc/net/route"), networkInterfaces()).join(" ")
  }
  yield* fs.writeFileString("/tmp/edge.caddy", applyPolicies(routes.join("\n"), policies))
}).pipe(Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]), NodeRuntime.runMain)
