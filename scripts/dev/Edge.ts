/**
 * Local HTTPS routes for enabled fixture applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { fixtureApplications } from "@envoyos/protocol/Application"
import { contentSecurityPolicy } from "@envoyos/protocol/SecurityPolicy"
import { verifiedAssets } from "@envoyos/runtime/Server"
import { Config, Effect, FileSystem } from "effect"
import { createHash } from "node:crypto"

import { buildWallpapers } from "../web/WallpaperPacks.ts"
import type { LocalApp } from "./Applications.ts"
import { liveRoutes } from "./Live.ts"

/**
 * Writes changed Caddy routes and returns the enabled hosts and a digest of both configuration files.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const edgeConfig = Effect.fn("Dev.edgeConfig")(function*(installed: ReadonlyArray<LocalApp>) {
  const fs = yield* FileSystem.FileSystem
  const disabled = (yield* Config.String("DISABLED").pipe(Config.withDefault(""))).split(",")
  const apps = fixtureApplications("os.localhost").filter((app) => !disabled.includes(app.id))

  yield* buildWallpapers()

  const sites = apps.map(({ id, host, proxy }) => {
    const route = proxy ?
      `handle_path /api/* {
    rewrite * /${id}{uri}
    reverse_proxy {$API_UPSTREAM}
  }` :
      ""
    return `${host} {
  ${route}
  import static ${id}
}`
  })

  sites.push("ui.os.localhost {\n  import static uikit\n}")
  if (installed.length) {
    sites.push(...liveRoutes(installed))
  } else {
    for (const id of ["home", "console", "share"]) {
      const { release, files } = verifiedAssets("apps/" + id + "/dist/web")
      const paths = [...files.values()].filter((file) => file.immutable).map((file) => "/" + file.path)
      sites.unshift(`(${id}-assets) {
  header X-Asset-Release ${release}
  @verified {
    path ${paths.join(" ")}
    file {path}
  }
  header @verified Cache-Control "public, max-age=31536000, immutable"
}`)
    }

    const frame = contentSecurityPolicy("frame", {
      api: "https://api.os.localhost:{$HTTPS_PORT}",
      home: "https://os.localhost:{$HTTPS_PORT}",
      scripts: []
    })

    sites.push(
      `console.os.localhost {
  @profile path /public/owner.png /public/owner.json
  handle @profile {
    reverse_proxy {$API_UPSTREAM}
  }
  import console-assets
  import static console
}`,
      `os.localhost {
  header Content-Security-Policy "frame-ancestors 'none'"
  @signin path /auth /auth/
  handle @signin {
    header Cache-Control "no-store"
    header Referrer-Policy no-referrer
    header Content-Security-Policy "default-src 'none'; frame-ancestors 'none'; script-src 'self'; connect-src 'self'; manifest-src 'self'; media-src 'self'; img-src 'self' https: data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'"
    rewrite * /index.html
    file_server
  }
  handle /frames/* {
    header Content-Security-Policy "${frame}"
    header Cache-Control "no-cache"
    file_server
  }
  @account path /auth/authorize /identity/* /public/owner.png /public/owner.json
  handle @account {
    reverse_proxy {$API_UPSTREAM}
  }
  handle_path /dist/wallpapers/* {
    root * /srv/wallpapers
    file_server
  }
  import home-assets
  import static home
}`,
      "share.os.localhost {\n  import share-site\n}"
    )
  }

  const path = installed.length ? ".envoyos/apps.caddy" : ".envoyos/sites.caddy"
  const contents = sites.join("\n") + "\n"
  if (!(yield* fs.exists(path)) || (yield* fs.readFileString(path)) !== contents) {
    yield* fs.makeDirectory(".envoyos", { recursive: true })
    yield* fs.writeFileString(path, contents)
  }

  const caddyfile = yield* fs.readFileString("infrastructure/caddy/Caddyfile")
  const revision = createHash("sha256").update(caddyfile).update(contents).digest("hex")
  return {
    revision,
    hosts: [
      "os.localhost",
      "ui.os.localhost",
      "console.os.localhost",
      ...apps.map((app) => app.host),
      ...installed.map((app) => app.slug + ".os.localhost")
    ]
  }
})
