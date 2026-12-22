/**
 * A short-lived, single-use browser session on the replacement machine.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpServer } from "@effect/platform-node"
import { opaqueToken } from "@envoyos/crypto/Random"
import { kitLimit } from "@envoyos/protocol/RecoveryKit"
import { ByteSize, Clock, Console, Deferred, Effect, FileSystem, Redacted } from "effect"
import { HttpIncomingMessage, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

import {
  HostPrecondition,
  HostStateInvalid,
  HostUsage,
  isHostError,
  RecoveryRefused,
  ReviewChanged
} from "./HostError.ts"
import { authorizeRecovery, inspectKit, replaceHost } from "./Replacement.ts"
import { page, script, stylesheet } from "./ReplacementPage.ts"

const headers = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
}

const problem = (status: number, message: string) => HttpServerResponse.jsonUnsafe({ message }, { status, headers })

/**
 * Handle one request of the browser recovery session.
 * @internal
 */
export const recoverySession = Effect.fnUntraced(function*(
  source: { manifest: string; key: string },
  origin: string,
  proof: string
) {
  const deadline = (yield* Clock.currentTimeMillis) + 900000
  const done = yield* Deferred.make<boolean>()
  let preview: Effect.Success<ReturnType<typeof inspectKit>> | undefined
  let busy = false
  let spent = false

  const clear = () => {
    if (preview) Redacted.value(preview.kit).fill(0)
    preview = undefined
  }
  yield* Effect.addFinalizer(() => Effect.sync(clear))

  const handle = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const { url, method } = request
    if (request.headers.host !== new URL(origin).host) return problem(403, "Use the local recovery address.")
    if (method === "GET") {
      if (url === "/") return HttpServerResponse.text(page, { contentType: "text/html", headers })
      if (url === "/recover.js") return HttpServerResponse.text(script, { contentType: "text/javascript", headers })
      if (url === "/recover.css") return HttpServerResponse.text(stylesheet, { contentType: "text/css", headers })
    }
    if (method !== "POST" || (url !== "/inspect" && url !== "/restore")) return problem(404, "Unknown request.")
    if (request.headers.origin !== origin || request.headers.authorization !== "Bearer " + proof) {
      return problem(403, "Open the private link printed by the installer.")
    }
    if (spent || (yield* Clock.currentTimeMillis) >= deadline) return problem(410, "This recovery link expired.")
    if (busy) return problem(409, "An operation is already in progress.")
    busy = true

    // HttpServer runs the request to completion even if the owner disconnects during a restore.
    return yield* Effect.gen(function*() {
      const limit = url === "/inspect" ? kitLimit + 4097 : 4096
      const payload = yield* request.arrayBuffer.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit))
      )
      if (payload.byteLength > limit) return problem(413, "Recovery input is too large.")
      const body = Buffer.from(payload)
      yield* Effect.addFinalizer(() => Effect.sync(() => body.fill(0)))

      if ((yield* Clock.currentTimeMillis) >= deadline) return problem(410, "This recovery link expired.")
      if (url === "/inspect") {
        clear()
        preview = yield* inspectKit(body, source)
        return HttpServerResponse.jsonUnsafe(preview.preview, { headers })
      }
      if (!preview) return problem(409, "Check the kit before choosing a recovery point.")

      const decision = yield* authorizeRecovery(body.toString("utf8"), preview.preview)
      spent = true

      const result = yield* replaceHost(source, preview.kit, decision).pipe(Effect.exit)
      clear()
      const success = result._tag === "Success"
      yield* Deferred.succeed(done, success)
      if (!success) {
        return problem(500, "Recovery stopped. Keep the old host offline. Check this terminal before retrying.")
      }

      return HttpServerResponse.jsonUnsafe({ restored: true }, { headers })
    }).pipe(
      Effect.scoped,
      Effect.catch((error) =>
        isHostError(error)
          ? Effect.succeed(problem(400, error.message))
          : Effect.logError("Recovery request failed", error).pipe(
            Effect.as(problem(400, "Cannot read recovery inputs."))
          )
      ),
      Effect.ensuring(Effect.sync(() => {
        busy = false
      }))
    )
  })

  return { handle, restoring: () => spent, result: Deferred.await(done) }
})

/**
 * Serve the recovery page on a private link.
 * @internal
 */
export const recoverBrowser = Effect.fnUntraced(function*(options: { port: number; manifest: string; key: string }) {
  if (!process.stdout.isTTY) {
    return yield* new HostUsage({ message: "Use a private interactive terminal for the recovery link." })
  }
  if (options.port < 1024 || options.port > 65535) {
    return yield* new HostUsage({ message: "Use a port between 1024 and 65535." })
  }

  const fs = yield* FileSystem.FileSystem
  const unreadable = (file: string) =>
    new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })
  const entries = yield* fs.readDirectory(".").pipe(Effect.mapError(() => unreadable(".")))
  if (entries.some((name) => name !== ".operation")) {
    return yield* new RecoveryRefused({
      message: "Open the recovery wizard from a new, empty installation directory.",
      reason: "Occupied"
    })
  }

  const origin = "http://127.0.0.1:" + options.port
  const proof = opaqueToken()
  const session = yield* recoverySession(options, origin, proof)

  yield* Effect.gen(function*() {
    yield* HttpServer.serveEffect(session.handle)
    yield* Console.log("On a remote host, forward this port over SSH from your computer in a second terminal.")
    yield* Console.log("ssh -N -L " + options.port + ":127.0.0.1:" + options.port + " user@new-host")
    yield* Console.log("Open this private link within 15 minutes. Do not share it.\n" + origin + "/#" + proof)

    const restored = yield* session.result.pipe(Effect.timeout("15 minutes"), Effect.result)
    if (restored._tag === "Failure") {
      if (!session.restoring()) {
        return yield* new ReviewChanged({ message: "Recovery link expired. Run envoyos recover-browser again." })
      }
    }
    const success = yield* session.result
    yield* Effect.sleep("1 second")
    if (!success) {
      return yield* (yield* fs.exists("state.json").pipe(Effect.mapError(() => unreadable("state.json"))))
        ? new HostPrecondition({
          message: "The replacement is on disk but did not start.",
          next: "Check DNS, Docker and available ports, then retry envoyos start."
        })
        : new HostPrecondition({
          message: "No installation was activated.",
          next: "Review backup permissions, disk space and the restore logs before retrying."
        })
    }
    yield* Console.log("Recovery complete. Keep the old host offline and verify the new owner login.")
  }).pipe(
    Effect.provide(NodeHttpServer.layer(
      () => createServer({ requestTimeout: 120000 }),
      { host: "127.0.0.1", port: options.port }
    )),
    Effect.catchTag("ServeError", () =>
      Effect.fail(
        new HostPrecondition({
          message: "Cannot open the recovery link on 127.0.0.1:" + options.port + ".",
          next: "Free that port or pass another --port."
        })
      ))
  )
})
