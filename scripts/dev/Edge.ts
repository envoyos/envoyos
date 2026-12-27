/**
 * Local HTTPS routes for enabled fixture applications.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { fixtureApplications } from "@envoyos/fixture-contract/Applications"
import { verifiedAssets } from "@envoyos/runtime/Server"
import { Config, Effect, FileSystem } from "effect"

import { applyPolicies, edgePolicies, type RenderedSite } from "../web/EdgePolicies.ts"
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

  yield* buildWallpapers({ reuse: true })

  // The production policies with local origins. Vite documents differ from the build, so live mode hashes nothing.
  const rendered: Array<RenderedSite> = []
  for (const id of ["home", "console", "share", "uikit"] as const) {
    const file = "apps/" + id + "/dist/web/index.html"
    const built = id === "uikit" || !installed.length
    rendered.push({ id, html: built && (yield* fs.exists(file)) ? yield* fs.readFileString(file) : "" })
  }
  const policies = edgePolicies(
    {
      domain: "os.localhost",
      origins: { api: "https://api.os.localhost:{$HTTPS_PORT}", home: "https://os.localhost:{$HTTPS_PORT}" }
    },
    rendered,
    "https://storage.os.localhost:{$HTTPS_PORT}"
  )

  const sites = apps.map(({ id, host, proxy }) => {
    const route = proxy ?
      `handle_path /api/* {
    rewrite * /${id}{uri}
    reverse_proxy {$API_UPSTREAM}
  }` :
      ""
    return `${host} {
  import security
  ${route}
  import static ${id}
}`
  })

  sites.unshift(`(security) {
  header {
    {$HSTS}
    X-Content-Type-Options nosniff
    ?Referrer-Policy strict-origin-when-cross-origin
    ?Permissions-Policy "{$PERMISSIONS_POLICY}"
    ?Cross-Origin-Opener-Policy same-origin
  }
}`)
  sites.push(`ui.os.localhost {
  import security
  header Content-Security-Policy "{$CSP_UIKIT}"
  import static uikit
}`)
  if (installed.length) {
    sites.push(...liveRoutes(installed))
  } else {
    for (const id of ["home", "console", "share"]) {
      const { release, files } = yield* verifiedAssets("apps/" + id + "/dist/web")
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

    sites.push(
      `console.os.localhost {
  import security
  header Content-Security-Policy "{$CSP_CONSOLE}"
  @profile path /public/owner.png /public/owner.json
  handle @profile {
    reverse_proxy {$API_UPSTREAM}
  }
  import console-assets
  import static console
}`,
      `os.localhost {
  import security
  header Content-Security-Policy "{$CSP_HOME}"
  @signin path /auth /auth/
  handle @signin {
    header Cache-Control "no-store"
    header Referrer-Policy no-referrer
    header Content-Security-Policy "{$CSP_AUTH}"
    rewrite * /auth.html
    file_server
  }
  handle /frames/* {
    header Content-Security-Policy "{$CSP_FRAME}"
    header Cache-Control "no-cache"
    file_server
  }
  @account path /auth/authorize /identity/* /.well-known/webauthn /public/owner.png /public/owner.json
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
      `share.os.localhost {
  import security
  header Content-Security-Policy "{$CSP_SHARE}"
  header Referrer-Policy no-referrer
  @services path /identity/* /login /callback /storage/* /search /telemetry/browser
  handle @services {
    reverse_proxy {$API_UPSTREAM}
  }
  import share-assets
  import static share
}`
    )
  }

  const path = installed.length ? ".envoyos/apps.caddy" : ".envoyos/sites.caddy"
  const contents = applyPolicies(sites.join("\n") + "\n", policies)
  if (!(yield* fs.exists(path)) || (yield* fs.readFileString(path)) !== contents) {
    yield* fs.makeDirectory(".envoyos", { recursive: true })
    yield* fs.writeFileString(path, contents)
  }

  const caddyfile = yield* fs.readFileString("infrastructure/caddy/Caddyfile")
  const revision = sha256Hex(caddyfile + contents)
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
