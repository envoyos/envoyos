/**
 * Connect the edge to a separate network for each managed origin.
 * @stability unstable
 * @since 0.0.1
 */
import { Release } from "@envoyos/applications/Release"
import { Effect, Schema } from "effect"

import type { Deployment } from "./AppCompose.ts"
import { databaseName, docker, type OperatorHost } from "./AppOperator.ts"

const reload =
  "export HOME_HOST=\"${OS_HOME_SUBDOMAIN:+home.}$OS_DOMAIN\"; caddy reload --address unix//tmp/control.sock --config /tmp/edge.caddy --adapter caddyfile"

/** @internal */
export const container = Effect.fnUntraced(function*(id: string, all = false) {
  const output = yield* docker([
    "ps",
    ...all ? ["-a"] : [],
    "--filter",
    "label=com.docker.compose.project=" + databaseName(id),
    "--filter",
    "label=com.docker.compose.service=app",
    "--quiet",
    "--no-trunc"
  ])
  if (!/^[0-9a-f]{64}$/.test(output)) return yield* Effect.fail("Expected one application container.")
  return output
})

/** @internal */
export const route = Effect.fn("Host.route")(function*(host: OperatorHost, app: Deployment, enabled: boolean) {
  const label = app.origin.slice(8).split(".")[0]
  if (
    !host.managed || !app.managed || !Schema.is(Release.fields.manifest.fields.id)(label) ||
    app.origin !== "https://" + label + "." + host.domain
  ) return yield* Effect.fail("Invalid managed origin.")
  const edge = yield* host.edge
  const name = databaseName(app.id)
  const network = name + "_front"
  const path = "/tmp/routes/" + name + ".caddy"
  const exists = yield* docker(["network", "ls", "--filter", "name=^" + network + "$", "-q"])
  if (exists) {
    const owner = yield* docker(["network", "inspect", network, "--format", "{{index .Labels \"envoyos.project\"}}"])
    if (owner !== host.project) return yield* Effect.fail("Another deployment owns this network.")
  }
  if (!enabled) {
    yield* docker(["exec", edge, "sh", "-ec", "rm -f \"$1\"; " + reload, "sh", path])
    if (exists) {
      const ids = yield* docker([
        "network",
        "inspect",
        network,
        "--format",
        "{{range $id, $_ := .Containers}}{{$id}} {{end}}"
      ])
      for (const id of ids.split(" ").filter(Boolean)) {
        if (id !== edge && id !== (yield* container(app.id, true))) {
          return yield* Effect.fail("Unexpected routing network member.")
        }
        yield* docker(["network", "disconnect", network, id])
      }
      yield* docker(["network", "rm", network])
    }
    return
  }
  if (!exists) yield* docker(["network", "create", "--internal", "--label", "envoyos.project=" + host.project, network])
  const attached = yield* docker(["network", "inspect", network, "--format", "{{json .Containers}}"])
  const api = yield* container(app.id)
  if (!attached.includes(api)) yield* docker(["network", "connect", "--alias", name, network, api])
  if (!attached.includes(edge)) yield* docker(["network", "connect", network, edge])
  const config = "http://" + label + "." + host.domain + ":8080 {\n reverse_proxy " + name + ":4100\n}\n"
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
