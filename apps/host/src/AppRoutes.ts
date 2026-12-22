/**
 * Connect the edge to a separate network for each managed origin.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { applicationProxy, type Deployment, members, workload } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { composeService, docker } from "./Docker.ts"
import { HostStateInvalid } from "./HostError.ts"
import { managedLabel } from "./RouteProof.ts"
import { removeStatic, stageStatic, staticReady } from "./StaticApp.ts"

/**
 * The shell command that reloads the edge Caddy configuration.
 * @internal
 */
export const reload =
  "export HOME_HOST=\"${OS_HOME_SUBDOMAIN:+home.}$OS_DOMAIN\"; caddy reload --address unix//tmp/control.sock --config /tmp/edge.caddy --adapter caddyfile"

/**
 * The ID of the app's container.
 * @internal
 */
export const container = Effect.fnUntraced(function*(app: Deployment, all = false) {
  const output = yield* composeService(workload(app), "app", { all })
  if (!/^[0-9a-f]{64}$/.test(output)) {
    return yield* new HostStateInvalid({ message: "Expected one container for " + app.slug + "." })
  }
  return output
})

const publish = Effect.fnUntraced(function*(edge: string, path: string, config: string) {
  yield* docker([
    "exec",
    "-i",
    edge,
    "sh",
    "-ec",
    "cat > \"$1.tmp\"; if cmp -s \"$1.tmp\" \"$1\"; then rm \"$1.tmp\"; exit; fi; " +
    "if test -f \"$1\"; then cp \"$1\" \"$1.previous\"; fi; mv \"$1.tmp\" \"$1\"; " + reload +
    " || { if test -f \"$1.previous\"; then mv \"$1.previous\" \"$1\"; else rm -f \"$1\"; fi; exit 1; }; rm -f \"$1.previous\"",
    "sh",
    path
  ], { input: config })
})

// Each installation has a separate internal bridge. A different bridge cannot use this virtual host.
/**
 * The Caddy gateway block that lets an app's subnet reach the exchange endpoints.
 * @internal
 */
export function gateway(address: string, subnet: string, domain: string) {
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

/**
 * Publish, prepare, probe or withdraw the edge route of an app.
 * @internal
 */
export const route = Effect.fn("Host.route")(
  function*(host: OperatorHost, app: Deployment, enabled: boolean | "prepare" | "probe") {
    const label = managedLabel(host.domain, app.origin)
    if (!label || app.project !== host.project || !host.managed || !app.managed || app.issuer !== host.issuer) {
      return yield* new HostStateInvalid({
        message: "The managed origin " + app.origin + " does not belong to this host."
      })
    }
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
      } else if (enabled === "probe" || !(yield* staticReady(edge, app))) {
        yield* publish(edge, path, yield* stageStatic(edge, app, enabled === "probe"))
      }
      return
    }
    const internal = "/tmp/routes/" + name + "-issuer.caddy"
    const exists = yield* docker(["network", "ls", "--filter", "name=^" + network + "$", "-q"])
    const attached = exists ? yield* members(network, host.project) : ""
    const ids = exists ?
      Object.keys(
        yield* Schema.decodeUnknownEffect(
          Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
        )(attached).pipe(
          Effect.mapError(() =>
            new HostStateInvalid({ message: "Docker listed unreadable members for " + network + "." })
          )
        )
      ) :
      []
    const others = ids.filter((id) => id !== edge)
    if (others.length > 1 || (others.length === 1 && others[0] !== (yield* container(app, true)))) {
      return yield* new HostStateInvalid({ message: "Unexpected member on the routing network " + network + "." })
    }
    if (!enabled) {
      yield* docker(["exec", edge, "sh", "-ec", "rm -f \"$1\" \"$2\"; " + reload, "sh", path, internal])
      if (exists) {
        for (const id of ids) yield* docker(["network", "disconnect", network, id])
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
      return yield* new HostStateInvalid({
        message: "Expected an internal application network with an IPv4 subnet for " + network + "."
      })
    }
    const address = app.id + ".issuer.invalid"
    if (!attached.includes(edge)) {
      yield* docker(["network", "connect", "--alias", address, network, edge])
    }
    yield* publish(edge, internal, gateway(address, subnet, host.domain))
    // The old and new containers share a Compose alias. Close it before replacing the process.
    if (enabled === "prepare" || enabled === "probe") {
      yield* publish(
        edge,
        path,
        `http://${label}.${host.domain}:8080 {
  import ownership
  import security
  handle /health {
    reverse_proxy ${name}:4100
  }
  handle {
    respond "Waiting for activation" 503
  }
}
`
      )
      return
    }

    const api = yield* container(app)
    if (!attached.includes(api)) yield* docker(["network", "connect", "--alias", name, network, api])
    yield* publish(edge, path, applicationProxy("http://" + label + "." + host.domain + ":8080", name + ":4100", true))
  }
)
