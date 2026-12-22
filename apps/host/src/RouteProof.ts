/**
 * Prove the public proxy reaches this project's edge before releasing a callback or installing a workload.
 * @stability unstable
 * @since 0.0.1
 */
import { Release } from "@envoyos/applications/Release"
import { secretHex } from "@envoyos/crypto/Random"
import { Effect, Schema } from "effect"

import type { OperatorHost } from "./AppOperator.ts"
import { docker } from "./Docker.ts"

// The temporary names resolve to the browser's loopback. Probe the TLS service on the
// project network with the same Host, SNI and CA the browser will use.
const localProbe = `
  const fs = require("node:fs")
  const [name, path] = process.argv.slice(1)
  const req = require("node:https").get({
    hostname: "https", servername: name, headers: { host: name },
    ca: fs.readFileSync(0), path, signal: AbortSignal.timeout(10000)
  }, res => {
    if (res.statusCode !== 200 || res.headers["x-envoyos-host"] !== name) process.exit(1)
    res.pipe(process.stdout)
  })
  req.on("error", () => process.exit(1))
`

/** @internal */
export function managedLabel(domain: string, origin: string) {
  const label = origin.slice(8).split(".")[0]
  return label && Schema.is(Release.fields.manifest.fields.id)(label) &&
      !["alpha", "beta", "uikit", "favicon"].includes(label) &&
      origin === "https://" + label + "." + domain && origin.length <= 261
    ? label
    : undefined
}

/** @internal */
export const proveRoutes = Effect.fn("Host.proveRoutes")(function*(
  host: OperatorHost,
  names: ReadonlyArray<string>
) {
  const edge = yield* host.edge
  const ca = host.domain === "workspace.localhost"
    ? yield* docker(["exec", yield* host.https, "cat", "/data/caddy/pki/authorities/local/root.crt"])
    : undefined
  const nonce = secretHex()
  const proof = secretHex()
  const file = "/tmp/checks/.well-known/envoyos/" + nonce
  yield* docker([
    "exec",
    "-i",
    edge,
    "sh",
    "-ec",
    "mkdir -p /tmp/checks/.well-known/envoyos && cat > \"$1\"",
    "sh",
    file
  ], { input: proof })

  yield* Effect.forEach(names, (name) => {
    if (ca) {
      return docker(["exec", "-i", edge, "node", "-e", localProbe, name, "/.well-known/envoyos/" + nonce], {
        input: ca
      }).pipe(
        Effect.flatMap((body) => body === proof ? Effect.void : Effect.fail("Private HTTPS route failed for " + name))
      )
    }
    return Effect.tryPromise({
      try: async (signal) => {
        const response = await fetch("https://" + name + "/.well-known/envoyos/" + nonce, {
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
        })
        if (response.status !== 200 || response.headers.get("x-envoyos-host") !== name || !response.body) {
          await response.body?.cancel()
          return false
        }
        let size = 0
        for await (const bytes of response.body) {
          if (
            size + bytes.length > proof.length ||
            Buffer.from(bytes).toString() !== proof.slice(size, size + bytes.length)
          ) return false
          size += bytes.length
        }
        return size === proof.length
      },
      catch: () => "Check DNS, HTTPS and redirects for " + name + ". Route it to this project's edge on port 8080."
    }).pipe(Effect.flatMap((verified) =>
      verified ?
        Effect.void :
        Effect.fail(name + " did not reach this installation. Check the route and preserve the Host header.")
    ))
  }, { concurrency: 3, discard: true }).pipe(
    Effect.ensuring(
      docker(["exec", edge, "rm", "-f", file]).pipe(
        Effect.catch(() => Effect.logWarning("Could not remove an expired edge challenge."))
      )
    )
  )
})

/** @internal */
export const proveApp = Effect.fnUntraced(function*(host: OperatorHost, origin: string) {
  if (!host.managed || !managedLabel(host.domain, origin)) return yield* Effect.fail("Choose an unused app subdomain.")
  yield* proveRoutes(host, [origin.slice(8)])
})
