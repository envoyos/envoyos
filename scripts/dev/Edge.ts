/**
 * Local HTTPS routes for enabled fixture applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { fixtureApplications, registeredApplications } from "@envoyos/protocol/Application"
import { Config, Effect, FileSystem } from "effect"
import { createHash } from "node:crypto"

/**
 * Writes changed Caddy routes and returns the enabled hosts and a digest of both configuration files.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const edgeConfig = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const disabled = (yield* Config.String("ENVOYOS_DISABLED").pipe(Config.withDefault(""))).split(",")
  const apps = [
    ...fixtureApplications("envoyos.localhost"),
    ...registeredApplications("envoyos.localhost").filter((app) => app.capabilities?.includes("web"))
  ].filter((
    app
  ) => !disabled.includes(app.id))

  const sites = apps.map(({ id, host, proxy }) => {
    const route = proxy ?
      `handle_path /api/* {
    rewrite * /${id}{uri}
    reverse_proxy server:8080
  }` :
      ""
    return `${host} {
  ${route}
  import static ${id === "alpha" || id === "beta" ? id : "products/" + id}
}`
  })

  sites.push(
    "console.envoyos.localhost {\n  import static console\n}",
    "envoyos.localhost {\n  import static home\n}",
    "ui.envoyos.localhost {\n  import static uikit\n}"
  )

  const path = ".envoyos/sites.caddy"
  const contents = sites.join("\n") + "\n"
  if (!(yield* fs.exists(path)) || (yield* fs.readFileString(path)) !== contents) {
    yield* fs.makeDirectory(".envoyos", { recursive: true })
    yield* fs.writeFileString(path, contents)
  }

  const caddyfile = yield* fs.readFileString("infrastructure/caddy/Caddyfile")
  const revision = createHash("sha256").update(caddyfile).update(contents).digest("hex")
  return {
    revision,
    hosts: ["envoyos.localhost", "ui.envoyos.localhost", "console.envoyos.localhost", ...apps.map((app) => app.host)]
  }
})
