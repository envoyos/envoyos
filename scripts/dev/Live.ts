/**
 * Isolated Vite processes share the public HTTPS origins with the real backends.
 * @stability unstable
 * @since 0.0.1
 */
import { gateway } from "@envoyos/host/AppRoutes"
import { Effect, FileSystem, Path, Redacted } from "effect"

import { databaseUrl, type LocalApp } from "./Applications.ts"
import { DevSetupInvalid } from "./DevError.ts"

/**
 * The live stack's internal networks. The stop command needs the same names after the app directories are gone.
 * @internal
 */
export const networks = { frontend: { internal: true }, applications: { internal: true } }

const system = ["home", "console", "share"]

const vite = Effect.fnUntraced(function*(
  image: string,
  root: string,
  target: string,
  site: string,
  sources: ReadonlyArray<string>
) {
  const fs = yield* FileSystem.FileSystem
  // Sources are compared after symlinks resolve, so the root must be resolved too.
  const checkout = yield* fs.realPath(root)
  const volumes = []

  for (const source of [site + "/index.html", site + "/public", site + "/src", ...sources]) {
    const path = root + "/" + source
    if (!(yield* fs.exists(path))) continue
    if (!(yield* fs.realPath(path)).startsWith(checkout + "/")) {
      return yield* new DevSetupInvalid({ message: path + " resolves outside the checkout. Replace the symlink." })
    }

    volumes.push({ type: "bind", source: path, target: target + "/" + source, read_only: true })
  }

  return {
    image,
    pull_policy: "never",
    working_dir: target + "/" + site,
    entrypoint: ["pnpm", "exec", "vite"],
    command: ["--host", "0.0.0.0", "--port", "5173", "--strictPort"],
    networks: ["frontend"],
    volumes,
    healthcheck: {
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:5173/@vite/client').then(r=>process.exit(r.ok?0:1))"],
      interval: "30s",
      start_period: "60s",
      start_interval: "1s",
      timeout: "3s",
      retries: 25
    }
  }
})

/**
 * Builds the Compose overlay that runs the local apps beside the development stack.
 * @internal
 */
export const overlay = Effect.fn("Dev.overlay")(
  function*(project: string, apps: ReadonlyArray<LocalApp>, port: string, seed: boolean) {
    const path = yield* Path.Path
    const services: Record<string, object> = {
      postgres: { networks: ["default", "applications"] },
      edge: {
        networks: {
          frontend: {},
          applications: { aliases: apps.map(({ id }) => id + ".issuer.invalid") }
        },
        environment: {
          DEV_SITES: "apps.caddy",
          STORAGE_CLIENTS: ["alpha", "beta", "share", ...apps.map(({ slug }) => slug)].join("|")
        }
      }
    }

    for (const site of system) {
      const service = yield* vite(project + "-vite", path.resolve("."), "/workspace", "apps/" + site, [
        ...(site === "home" ? ["apps/home/dist/wallpapers"] : []),
        "packages/ui/src",
        "packages/ui/styles",
        "packages/react/src",
        "packages/react-host/src",
        "packages/sdk/src",
        "packages/client/src"
      ])
      // The image leaves out every dist/, so the Vite config's workspace imports must load from source.
      services["vite-" + site] = { ...service, environment: { NODE_OPTIONS: "--conditions=workspace-source" } }
    }

    for (const app of apps) {
      const { slug, root, tag, extension } = app
      services["web-" + slug] = yield* vite(tag, root, "/app", "web", [
        "ui/src",
        "ui/styles",
        "domain/src",
        "x/src",
        "shared"
      ])
      services["app-" + slug] = {
        profiles: ["installed"],
        image: tag,
        pull_policy: "never",
        entrypoint: ["node", "dist/server/Main.js"],
        networks: ["applications"],
        environment: {
          ENVOYOS_INSTALLATION: app.id,
          ENVOYOS_ORIGIN: app.origin,
          ENVOYOS_ISSUER: "https://api.os.localhost:" + port,
          ENVOYOS_TRANSPORT: "private",
          ENVOYOS_CREDENTIAL: Redacted.value(app.credential),
          DATABASE_URL: databaseUrl(app),
          DATABASE_POOL_MAX: String(app.connections),
          HOST: "0.0.0.0",
          PORT: "4100",
          ...seed ? { ENVOYOS_DEV_SEED: "true" } : {},
          ...extension ? { [extension.name]: extension.value } : {}
        },
        healthcheck: {
          test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:4100/health').then(r=>process.exit(r.ok?0:1))"],
          interval: "30s",
          start_period: "60s",
          start_interval: "1s",
          timeout: "4s",
          retries: 20
        }
      }
    }

    // Compose reads this through stdin. A bind path containing a dollar sign is literal.
    return JSON.stringify({ networks, services })
      .replaceAll("$", "$$$$")
  }
)

function frontend(service: string) {
  return `reverse_proxy ${service}:5173 {
      header_up -Cookie
      header_up -Authorization
    }`
}

/**
 * Builds the Caddy routes that send each public development origin to its Vite process.
 * @internal
 */
export function liveRoutes(apps: ReadonlyArray<LocalApp>) {
  const routes = system.map((site) => {
    const paths = site === "home"
      ? "/auth/authorize /identity/* /.well-known/webauthn"
      : site === "share"
      ? "/identity/* /login /callback /storage/* /search /telemetry/browser"
      : ""

    // Vite's preamble and hot reload run inline scripts, so only frame-ancestors is enforced here.
    const signin = site === "home" ?
      "\n  @signin path /auth /auth/\n  header @signin Content-Security-Policy-Report-Only \"{$CSP_AUTH}\"" :
      ""

    return `${site === "home" ? "" : site + "."}os.localhost {
  tls internal
  import security
  header Cache-Control no-store
  header Referrer-Policy no-referrer
  @document not path /frames/*
  header @document Content-Security-Policy "frame-ancestors 'none'"
  header @document Content-Security-Policy-Report-Only "{$CSP_${site.toUpperCase()}}"${signin}
  @api path /public/* ${paths}
  handle @api {
    reverse_proxy {$API_UPSTREAM}
  }
  handle {
    ${frontend("vite-" + site)}
  }
}`
  })

  for (const { slug, id } of apps) {
    routes.push(gateway(id + ".issuer.invalid", "private_ranges", "os.localhost:{$HTTPS_PORT}"))
    routes.push(`${slug}.os.localhost {
  tls internal
  import security
  header ?Cache-Control no-store
  header Content-Security-Policy "frame-ancestors 'none'"
  @websocket header Sec-WebSocket-Protocol vite-hmr
  @vite path / /index.html /package.json /@* /src/* /node_modules/* /assets/* /__vite* /favicon* /*.svg
  @navigation {
    method GET HEAD
    header Accept *text/html*
    not path /auth/* /health /health/* /api/* /${slug}/* /reviews/* /trial/* /transfers/* /images/*
  }
  route {
    handle @vite {
      ${frontend("web-" + slug)}
    }
    handle @navigation {
      ${frontend("web-" + slug)}
    }
    handle @websocket {
      ${frontend("web-" + slug)}
    }
    handle {
      reverse_proxy app-${slug}:4100
    }
  }
}`)
  }

  return routes
}
