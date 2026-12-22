/**
 * Exercise the static host against a locally built utility and the real edge image.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Config, Console, Effect } from "effect"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

import { Deployment } from "../src/AppCompose.ts"
import type { OperatorHost } from "../src/AppOperator.ts"
import { route } from "../src/AppRoutes.ts"
import { start } from "../src/AppStartup.ts"
import { docker } from "../src/Docker.ts"

Effect.gen(function*() {
  const image = yield* Config.NonEmptyString("STATIC_IMAGE")
  const web = yield* Config.NonEmptyString("EDGE_IMAGE")
  const edge = yield* Effect.acquireRelease(
    docker([
      "run",
      "-d",
      "--rm",
      "--network",
      "none",
      "--read-only",
      "--tmpfs",
      "/tmp:size=128m",
      "--entrypoint",
      "sh",
      web,
      "-ec",
      `mkdir /tmp/routes
cat > /tmp/edge.caddy <<'END'
{
 admin unix//tmp/control.sock
 persist_config off
 auto_https off
}
(ownership) {
 header X-Static-Test yes
}
import /tmp/routes/*.caddy
END
exec caddy run --config /tmp/edge.caddy --adapter caddyfile`
    ]),
    (id) => docker(["rm", "-f", id]).pipe(Effect.orDie)
  )
  const host: OperatorHost = {
    project: "static-test",
    domain: "example.test",
    issuer: "https://api.example.test",
    managed: true,
    server: "",
    backup: Effect.die("Unexpected backup request"),
    https: Effect.die("Unexpected local HTTPS request"),
    edge: Effect.succeed(edge),
    postgres: Effect.die("Static tool required PostgreSQL"),
    request: () => Effect.die("Static route required Core")
  }
  const app = {
    id: Deployment.fields.id.make(randomUUID()),
    project: host.project,
    slug: "counter",
    version: "0.0.1",
    origin: "https://counter.example.test",
    issuer: host.issuer,
    image,
    static: true as const,
    manual: false,
    managed: true,
    port: 4201
  }
  const verify = docker([
    "exec",
    edge,
    "node",
    "--input-type=module",
    "-e",
    `
    import assert from "node:assert/strict"
    import http from "node:http"
    const read = path => new Promise((resolve, reject) => {
      http.get({host:"127.0.0.1",port:8080,path,headers:{host:"counter.example.test"}}, res => {
        let text = ""
        res.on("data", chunk => text += chunk)
        res.on("end", () => resolve({text, headers:res.headers, status:res.statusCode}))
      }).on("error",reject)
    })
    const home = await read("/")
    assert.equal(home.status,200)
    assert.equal(home.headers["cache-control"],"no-cache")
    assert.ok(home.headers["content-security-policy"].includes("default-src 'none'"))
    const files = Array.from(home.text.matchAll(/(?:href|src)="(\\/assets\\/[^"]+)"/g))
    assert.ok(files.length)
    for (const [, path] of files) {
      const asset = await read(path)
      assert.equal(asset.status, 200)
      assert.ok(asset.text.length > 0)
      assert.ok(asset.headers["cache-control"].includes("immutable"))
    }
    assert.equal((await read("/assets/missing")).status,404)
    assert.equal((await read("/deep/link")).text,home.text)
    assert.equal(JSON.parse((await read("/health")).text).id,"counter")
  `
  ])
  yield* start(host, "", app, undefined, true)
  assert.match(String(yield* Effect.flip(verify)), /Docker exec failed/)
  yield* route(host, app, true)
  yield* verify
  yield* route(host, app, false)
  assert.match(String(yield* Effect.flip(verify)), /Docker exec failed/)
  yield* start(host, "", app)
  yield* verify
  yield* route(host, app, false)
  yield* Console.log("Static origin, asset caching, isolation, removal and restart passed.")
}).pipe(Effect.scoped, Effect.provide(NodeServices.layer), NodeRuntime.runMain)
