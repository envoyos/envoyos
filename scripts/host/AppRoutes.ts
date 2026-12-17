/**
 * Connect the edge to a separate network for each managed origin.
 * @stability unstable
 * @since 0.0.1
 */
import { Release } from "@envoyos/applications/Release"
import { Effect, Schema } from "effect"

import { applicationProxy, type Deployment, members, workload } from "./AppCompose.ts"
import { docker, type OperatorHost } from "./AppOperator.ts"
import { removeStatic, stageStatic, staticReady } from "./StaticApp.ts"

/** @internal */
export const reload =
  "export HOME_HOST=\"${OS_HOME_SUBDOMAIN:+home.}$OS_DOMAIN\"; caddy reload --address unix//tmp/control.sock --config /tmp/edge.caddy --adapter caddyfile"

/** @internal */
export const container = Effect.fnUntraced(function*(app: Deployment, all = false) {
  const output = yield* docker([
    "ps",
    ...all ? ["-a"] : [],
    "--filter",
    "label=com.docker.compose.project=" + workload(app),
    "--filter",
    "label=com.docker.compose.service=app",
    "--quiet",
    "--no-trunc"
  ])
  if (!/^[0-9a-f]{64}$/.test(output)) return yield* Effect.fail("Expected one application container.")
  return output
})

const publish = Effect.fnUntraced(function*(edge: string, path: string, config: string) {
  yield* docker([
    "exec",
    "-i",
    edge,
    "sh",
    "-ec",
    "cat > \"$1.tmp\"; if cmp -s \"$1.tmp\" \"$1\"; then rm \"$1.tmp\"; exit; fi; mv \"$1.tmp\" \"$1\"; " + reload +
    " || { rm -f \"$1\"; exit 1; }",
    "sh",
    path
  ], config)
})

// Each installation has a separate internal bridge. A different bridge cannot use this virtual host.
function gateway(address: string, subnet: string, domain: string) {
  return `http://${address}:8081 {
  @exchange {
    remote_ip ${subnet}
    method POST
    path /installed/session /installed/worker
  }
  @ready {
    remote_ip ${subnet}
    method GET
    path /health/ready
  }
  handle @exchange {
    reverse_proxy {$API_UPSTREAM:server:8080} {
      header_up Host api.${domain}
    }
  }
  handle @ready {
    reverse_proxy {$API_UPSTREAM:server:8080} {
      header_up Host api.${domain}
    }
  }
  handle {
    respond 404
  }
}
`
}

/** @internal */
export const route = Effect.fn("Host.route")(
  function*(host: OperatorHost, app: Deployment, enabled: boolean | "prepare") {
    const label = app.origin.slice(8).split(".")[0]
    if (
      app.project !== host.project || !host.managed || !app.managed ||
      !Schema.is(Release.fields.manifest.fields.id)(label) ||
      app.issuer !== host.issuer || app.origin !== "https://" + label + "." + host.domain
    ) return yield* Effect.fail("Invalid managed origin.")
    const edge = yield* host.edge
    const name = workload(app)
    const network = name + "_front"
    const path = "/tmp/routes/" + name + ".caddy"
    if (app.static) {
      if (!enabled) {
        yield* docker([
          "exec",
          edge,
          "sh",
          "-ec",
          "if test -f \"$1\"; then rm -f \"$1\"; " + reload + "; fi",
          "sh",
          path
        ])
        yield* removeStatic(edge, app)
      } else if (!(yield* staticReady(edge, app))) {
        yield* publish(edge, path, yield* stageStatic(edge, app))
      }
      return
    }
    const internal = "/tmp/routes/" + name + "-issuer.caddy"
    const exists = yield* docker(["network", "ls", "--filter", "name=^" + network + "$", "-q"])
    const attached = exists ? yield* members(network, host.project) : ""
    if (!enabled) {
      yield* docker(["exec", edge, "sh", "-ec", "rm -f \"$1\" \"$2\"; " + reload, "sh", path, internal])
      if (exists) {
        const ids = yield* docker([
          "network",
          "inspect",
          network,
          "--format",
          "{{range $id, $_ := .Containers}}{{$id}} {{end}}"
        ])
        for (const id of ids.split(" ").filter(Boolean)) {
          if (id !== edge && id !== (yield* container(app, true))) {
            return yield* Effect.fail("Unexpected routing network member.")
          }
          yield* docker(["network", "disconnect", network, id])
        }
        yield* docker(["network", "rm", network])
      }
      return
    }
    if (!exists) {
      yield* docker(["network", "create", "--internal", "--label", "envoyos.project=" + host.project, network])
    }
    const subnet = yield* docker([
      "network",
      "inspect",
      network,
      "--format",
      "{{if .Internal}}{{(index .IPAM.Config 0).Subnet}}{{end}}"
    ])
    if (!/^([0-9]{1,3}\.){3}[0-9]{1,3}\/[0-9]{1,2}$/.test(subnet)) {
      return yield* Effect.fail("Expected an internal application network with an IPv4 subnet.")
    }
    const address = app.id + ".issuer.invalid"
    if (!attached.includes(edge)) {
      yield* docker(["network", "connect", "--alias", address, network, edge])
    }
    yield* publish(edge, internal, gateway(address, subnet, host.domain))
    if (enabled === "prepare") return

    const api = yield* container(app)
    if (!attached.includes(api)) yield* docker(["network", "connect", "--alias", name, network, api])
    yield* publish(edge, path, applicationProxy("http://" + label + "." + host.domain + ":8080", name + ":4100"))
  }
)
