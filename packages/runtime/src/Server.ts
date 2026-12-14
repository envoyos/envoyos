/**
 * Composable Node HTTP layers for independent applications.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpServer } from "@effect/platform-node"
import type { Manifest } from "@envoyos/sdk/Application"
import { Config, Effect, Layer } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

/**
 * Bind to loopback until HOST is set. Closing the scope drains in-flight requests.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const server = Layer.unwrap(Effect.gen(function*() {
  const host = yield* Config.NonEmptyString("HOST").pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.Port("PORT").pipe(Config.withDefault(4100))

  return NodeHttpServer.layer(createServer, { host, port })
}))

/**
 * Expose application identity only after the router has acquired its dependencies.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const health = ({ id, version, format }: Manifest) =>
  HttpRouter.add("GET", "/health", HttpServerResponse.jsonUnsafe({ id, version, format, ready: true }))
