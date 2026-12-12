/**
 * Identity pages and browser sign-in endpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Unauthorized } from "@envoyos/identity/Contract"
import { authPage } from "@envoyos/identity/passkeys/Page"
import { viewerPage } from "@envoyos/sharing/Viewer"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect, FileSystem, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { navigation } from "./BrowserSession.ts"

/**
 * Mounts account and share pages on their designated hosts.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const identityRoutes = (config: ServerConfig) => {
  const navigate = navigation(config).pipe(Effect.catch((e) =>
    e instanceof Unauthorized ?
      Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag: "Unauthorized" }, { status: 401 })) :
      Effect.die(e)
  ))

  const page = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const auth = request.headers.host === "auth." + config.domain + config.suffix
    if (!auth && request.headers.host !== "share." + config.domain + config.suffix) {
      return HttpServerResponse.empty({ status: 404 })
    }
    if (request.url.split("?")[0] === "/browser.js") {
      const fs = yield* FileSystem.FileSystem
      const js = yield* fs.readFileString("apps/server/dist/browser/" + (auth ? "auth" : "share") + ".js")
      return HttpServerResponse.text(js, { contentType: "text/javascript" })
    }
    const sources = auth ? "" : (yield* StorageProvider).origins.join(" ")
    return HttpServerResponse.text(auth ? authPage : viewerPage, {
      contentType: "text/html; charset=utf-8",
      headers: {
        "content-security-policy":
          "default-src 'none'; frame-ancestors 'none'; script-src 'self'; connect-src 'self' " + sources +
          "; media-src 'self'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
      }
    })
  }).pipe(Effect.orDie)

  return Layer.mergeAll(
    HttpRouter.add("GET", "/", page),
    HttpRouter.add("GET", "/browser.js", page),
    ...["/login", "/callback", "/authorize", "/:app/login", "/:app/callback", "/system/session"].map((path) =>
      HttpRouter.add("GET", path as `/${string}`, navigate)
    )
  )
}
