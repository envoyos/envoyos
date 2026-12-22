/**
 * The private listener stays on loopback. Only explicitly approved public names can join a new listener.
 * @stability unstable
 * @since 0.0.1
 */
import { type Address, hostsFor } from "@envoyos/protocol/Domains"
import { Config, Effect, Redacted } from "effect"
import { isIPv4 } from "node:net"

import type { OperatorHost } from "./AppOperator.ts"
import { reload } from "./AppRoutes.ts"
import { docker } from "./Docker.ts"
import { composeSettings } from "./Environment.ts"
import { DockerFailed, HostStateInvalid, HostUsage } from "./HostError.ts"
import { write } from "./HostProviders.ts"
import { managedLabel } from "./RouteProof.ts"
import { currentAddress } from "./Setup.ts"

// The host passes the signed release's pins to the agent, as it does for the Core images.
const caddy = Config.NonEmptyString("CADDY_IMAGE")
const connector = Config.NonEmptyString("CLOUDFLARED_IMAGE")
const primary = Config.String("OS_PRIMARY_TLS").pipe(Config.withDefault(""))

/**
 * Render the edge routes, with an optional candidate address, and reload the edge.
 * @internal
 */
export const renderRoutes = Effect.fnUntraced(function*(host: OperatorHost, candidate?: Address) {
  yield* write("/provider-origin/staged.json", candidate ? JSON.stringify(candidate) : null)
  yield* docker(["exec", yield* host.edge, "sh", "-ec", "node /etc/caddy/edge.mjs && " + reload])
})

/**
 * The public listener's Caddy configuration for the given names.
 * @internal
 */
export function listener(names: ReadonlyArray<string>) {
  return "{\n admin unix//tmp/https.sock\n persist_config off\n servers {\n  protocols h1 h2\n }\n}\n" +
    (names.length ? names.join(", ") + " {\n reverse_proxy edge:8080\n}\n" : "http://:80 {\n respond 404\n}\n")
}

// The agent's Compose environment carries these. A missing one means a template from another release.
const agent = Config.all({
  method: Config.String("OS_INSTALL_METHOD"),
  caddy,
  connector,
  primary,
  logSize: composeSettings.OS_LOG_MAX_SIZE_MB,
  logFiles: composeSettings.OS_LOG_MAX_FILES
}).pipe(
  Effect.mapError(() =>
    new HostStateInvalid({
      message: "The agent environment is incomplete. Use the Compose template from this release."
    })
  )
)

// The public listener and tunnel face the internet, so bound them like the Compose services.
const isolated = (settings: { readonly logSize: number; readonly logFiles: number }) => [
  "--read-only",
  "--cap-drop",
  "ALL",
  "--security-opt",
  "no-new-privileges",
  "--tmpfs",
  "/tmp",
  "--restart",
  "unless-stopped",
  "--memory",
  "128m",
  "--pids-limit",
  "64",
  "--log-opt",
  "max-size=" + settings.logSize + "m",
  "--log-opt",
  "max-file=" + settings.logFiles
]

/**
 * Full IDs of the listener and tunnel containers the agent started for `project`, running or stopped. They sit
 * outside Compose, so Compose commands never reach them.
 * @internal
 */
export const routingContainers = Effect.fnUntraced(function*(project: string) {
  const rows = yield* docker([
    "ps",
    "-a",
    "--no-trunc",
    "--filter",
    "label=envoyos.routing",
    "--format",
    "{{.ID}} {{.Label \"envoyos.routing\"}}"
  ])
  return rows.split("\n").flatMap((row) => {
    const [id, label] = row.split(" ")
    return id && label?.startsWith(project + ".") ? [id] : []
  })
})

/**
 * Stop or start the listener and tunnel containers with the rest of `project`.
 * @internal
 */
export const controlRouting = Effect.fnUntraced(function*(project: string, action: "stop" | "start") {
  const ids = yield* routingContainers(project)
  if (ids.length) yield* docker([action, ...ids])
})

const idFor = Effect.fnUntraced(function*(host: OperatorHost, kind: string) {
  const id = yield* docker([
    "ps",
    "-aq",
    "--no-trunc",
    "--filter",
    "label=envoyos.routing=" + host.project + "." + kind
  ])
  if (id && !/^[a-f0-9]{64}$/.test(id)) {
    return yield* new HostStateInvalid({ message: "Multiple listeners found. Check the host." })
  }
  return id
})

const remove = Effect.fnUntraced(function*(host: OperatorHost, kind: string) {
  const id = yield* idFor(host, kind)
  if (id) yield* docker(["rm", "-f", id])
})

/**
 * Issue or reuse certificates for the current and candidate addresses.
 * @internal
 */
export const certificates = Effect.fnUntraced(
  function*(host: OperatorHost, labels: ReadonlyArray<string>, current: Address, candidate?: Address) {
    const settings = yield* agent
    const initial = settings.primary
    const managed = [current, candidate].filter((a): a is Address =>
      !!a && a.domain !== "workspace.localhost" && a.transport === "managed"
    )
    const names = new Set(managed.flatMap((address) => hostsFor(address, labels)))
    const config = initial.split(", ").filter(Boolean)
    if (initial && !config.includes("workspace.localhost")) {
      if (current.target === "existing") { for (const name of config) names.add(name) }
      yield* write("/provider-origin/https.caddy", listener([...names]))
      yield* docker([
        "exec",
        yield* host.https,
        "caddy",
        "reload",
        "--address",
        "unix//tmp/https.sock",
        "--config",
        "/provider-origin/https.caddy",
        "--adapter",
        "caddyfile"
      ])
      return
    }
    if (!names.size) return yield* remove(host, "https")
    if (settings.method !== "portable") {
      return yield* new HostUsage({ message: "Use the Dokploy proxy or a tunnel for this installation." })
    }

    const bind = managed[0]!.bind || managed[0]!.target
    if (!isIPv4(bind) || /^(0|127)\./.test(bind)) {
      return yield* new HostUsage({
        message: "Enter the non-loopback IPv4 address assigned to this server for ports 80 and 443."
      })
    }
    if (managed.some((item) => (item.bind || item.target) !== bind)) {
      return yield* new HostUsage({ message: "Keep the existing listener address when moving domains." })
    }

    const file = "/provider-origin/public.caddy"
    yield* write(file, listener([...names]))
    const id = yield* idFor(host, "https")
    if (id) {
      yield* docker([
        "exec",
        id,
        "caddy",
        "reload",
        "--address",
        "unix//tmp/https.sock",
        "--config",
        file,
        "--adapter",
        "caddyfile"
      ])
      return
    }
    const source = yield* docker([
      "inspect",
      "--format",
      "{{range .Mounts}}{{if eq .Destination \"/provider-origin\"}}{{.Source}}{{end}}{{end}}",
      yield* host.edge
    ])
    if (!source.startsWith("/") || source.includes(",")) {
      return yield* new HostStateInvalid({ message: "Check the public route volume." })
    }
    yield* docker([
      "run",
      "-d",
      ...isolated(settings),
      "--cap-add",
      "NET_BIND_SERVICE",
      "--label",
      "envoyos.routing=" + host.project + ".https",
      "--network",
      host.project + "_edge",
      "-p",
      bind + ":443:443",
      "-p",
      bind + ":80:80",
      "--mount",
      "type=bind,src=" + source + ",dst=/provider-origin,readonly",
      "-v",
      host.project + "_public_tls:/data",
      "--tmpfs",
      "/config",
      settings.caddy,
      "caddy",
      "run",
      "--config",
      file,
      "--adapter",
      "caddyfile"
    ], { timeout: "10 minutes" }).pipe(
      Effect.mapError((error) =>
        new DockerFailed({
          message: "Could not bind the public listener. Check the server IPv4 address and ports 80 and 443.",
          command: error.command,
          reason: error.reason,
          exitCode: error.exitCode
        })
      )
    )
  }
)

/**
 * Add certificates for app origins on a managed domain.
 * @internal
 */
export const extendCertificates = Effect.fnUntraced(
  function*(host: OperatorHost, apps: ReadonlyArray<{ origin: string }>) {
    const address = yield* currentAddress
    if (address.transport !== "managed" || address.domain === "workspace.localhost") return
    const names = apps.map((app) => managedLabel(host.domain, app.origin))
    yield* certificates(host, names.filter((label) => label !== undefined), address)
  }
)

const tunnelKind = (address: Address) => "tunnel-" + address.target.split(".")[0]

/**
 * Stop and remove the tunnel connector for an address.
 * @internal
 */
export const stopConnector = Effect.fnUntraced(function*(host: OperatorHost, address: Address) {
  if (address.transport !== "tunnel") return
  const kind = tunnelKind(address)
  yield* remove(host, kind)
  const name = host.project + "_" + kind
  const exists = yield* docker(["volume", "ls", "-q", "--filter", "label=envoyos.routing=" + host.project + "." + kind])
  if (exists === name) yield* docker(["volume", "rm", name])
})

/**
 * Start the tunnel connector for an address.
 * @internal
 */
export const startConnector = Effect.fnUntraced(
  function*(host: OperatorHost, address: Address, token: Redacted.Redacted<string>) {
    const kind = tunnelKind(address)
    if (yield* idFor(host, kind)) return

    const settings = yield* agent
    const volume = host.project + "_" + kind
    const label = "envoyos.routing=" + host.project + "." + kind
    const network = host.project + (settings.method === "portable" ? "_edge" : "_default")
    const image = yield* docker(["inspect", "--format", "{{.Image}}", yield* host.edge])
    yield* docker(["volume", "create", "--label", label, volume])
    if (
      (yield* docker(["volume", "inspect", "--format", "{{index .Labels \"envoyos.routing\"}}", volume])) !==
      host.project + "." + kind
    ) return yield* new HostStateInvalid({ message: "Connector volume already in use." })
    yield* docker([
      "run",
      "--rm",
      "-i",
      "--network",
      "none",
      "--user",
      "0",
      "--entrypoint",
      "sh",
      "-v",
      volume + ":/key",
      image,
      "-ec",
      "umask 077; cat >/key/token; chown 65532:65532 /key/token"
    ], { input: Redacted.value(token) })
    yield* docker([
      "run",
      "-d",
      ...isolated(settings),
      "--label",
      label,
      "--user",
      "65532:65532",
      "--network",
      network,
      "-v",
      volume + ":/key:ro",
      settings.connector,
      "tunnel",
      "--no-autoupdate",
      "run",
      "--token-file",
      "/key/token"
    ], { timeout: "10 minutes" })
  }
)
