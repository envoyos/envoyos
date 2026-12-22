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
import { HostUsage, RemoteUnavailable } from "./HostError.ts"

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

/**
 * The route label of a managed app origin, or nothing when the origin is not allowed.
 * @internal
 */
export function managedLabel(domain: string, origin: string) {
  const label = origin.slice(8).split(".")[0]
  return label && Schema.is(Release.fields.manifest.fields.id)(label) &&
      !["alpha", "beta", "uikit", "favicon"].includes(label) &&
      origin === "https://" + label + "." + domain && origin.length <= 261
    ? label
    : undefined
}

/**
 * Prove that the edge serves the named routes.
 * @internal
 */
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
    const url = "https://" + name + "/.well-known/envoyos/" + nonce
    if (ca) {
      // The probe exits non-zero for a wrong status or Host, so a Docker failure is a failed route too.
      const failed = new RemoteUnavailable({ message: "Private HTTPS route failed for " + name + ".", url })
      return docker(["exec", "-i", edge, "node", "-e", localProbe, name, "/.well-known/envoyos/" + nonce], {
        input: ca
      }).pipe(
        Effect.mapError(() => failed),
        Effect.flatMap((body) => body === proof ? Effect.void : Effect.fail(failed))
      )
    }
    return Effect.tryPromise({
      try: async (signal) => {
        const response = await fetch(url, {
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
        })
        const { status } = response
        if (status !== 200 || response.headers.get("x-envoyos-host") !== name || !response.body) {
          await response.body?.cancel()
          return { status, verified: false }
        }
        let size = 0
        for await (const bytes of response.body) {
          if (
            size + bytes.length > proof.length ||
            Buffer.from(bytes).toString() !== proof.slice(size, size + bytes.length)
          ) return { status, verified: false }
          size += bytes.length
        }
        return { status, verified: size === proof.length }
      },
      catch: () =>
        new RemoteUnavailable({
          message: "Check DNS, HTTPS and redirects for " + name + ". Route it to this project's edge on port 8080.",
          url
        })
    }).pipe(Effect.flatMap(({ status, verified }) =>
      verified ?
        Effect.void :
        Effect.fail(
          new RemoteUnavailable({
            message: name + " did not reach this installation. Check the route and preserve the Host header.",
            url,
            status
          })
        )
    ))
  }, { concurrency: 3, discard: true }).pipe(
    Effect.ensuring(
      docker(["exec", edge, "rm", "-f", file]).pipe(
        Effect.catch(() => Effect.logWarning("Could not remove an expired edge challenge."))
      )
    )
  )
})

/**
 * Prove that an unused app origin can route through this host.
 * @internal
 */
export const proveApp = Effect.fnUntraced(function*(host: OperatorHost, origin: string) {
  if (!host.managed || !managedLabel(host.domain, origin)) {
    return yield* new HostUsage({ message: "Choose an unused app subdomain." })
  }
  yield* proveRoutes(host, [origin.slice(8)])
})
