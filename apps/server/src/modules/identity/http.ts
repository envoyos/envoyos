/**
 * Identity pages and browser sign-in endpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Unauthorized } from "@envoyos/identity/Contract"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect, FileSystem, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { identityAssets } from "../../platform/http/IdentityAssets.ts"
import { cdnOrigin } from "../processing/Delivery.ts"
import { navigation } from "./BrowserSession.ts"
import { publicProfile } from "./PublicProfile.ts"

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
    const auth = request.headers.host === config.domain + config.suffix
    if (!auth && request.headers.host !== "share." + config.domain + config.suffix) {
      return HttpServerResponse.empty({ status: 404 })
    }
    const fs = yield* FileSystem.FileSystem
    const bundle = "apps/server/dist/browser/" + (auth ? "auth" : "share")

    const path = request.url.split("?")[0] ?? ""
    const contentType = identityAssets.get(path)
    if (contentType) {
      const bytes = yield* fs.readFile("apps/server/dist/browser" + path)
      return HttpServerResponse.uint8Array(bytes, { contentType })
    }

    if (path === "/browser.js" || path === "/auth/browser.js") {
      const js = yield* fs.readFileString(bundle + ".js")
      return HttpServerResponse.text(js, { contentType: "text/javascript" })
    }
    const sources = auth ? "" : (yield* StorageProvider).origins.join(" ")
    const styles = yield* fs.readFileString(bundle + ".css")
    const cdn = yield* cdnOrigin
    const document = yield* fs.readFileString(bundle + ".html")
    const html = cdn ?
      document.replace(
        /"(?:https:\/\/[^"/]+)?(\/assets\/[\w.-]+)"/g,
        (match, path: string) => identityAssets.get(path)?.startsWith("image/") ? "\"" + cdn + path + "\"" : match
      ) :
      document

    return HttpServerResponse.text(
      html.replace("</head>", () => "<style>" + styles + "</style></head>"),
      {
        contentType: "text/html; charset=utf-8",
        headers: {
          "content-security-policy":
            "default-src 'none'; frame-ancestors 'none'; script-src 'self'; connect-src 'self' " + sources +
            "; manifest-src 'self'; media-src 'self'; img-src 'self'" + (cdn ? " " + cdn : "") +
            "; font-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
        }
      }
    )
  }).pipe(Effect.orDie)

  return Layer.mergeAll(
    publicProfile(config),
    HttpRouter.add("GET", "/auth", page),
    HttpRouter.add("GET", "/auth/browser.js", page),
    HttpRouter.add("GET", "/", page),
    ...Array.from(identityAssets.keys(), (path) => HttpRouter.add("GET", path as `/${string}`, page)),
    HttpRouter.add("GET", "/browser.js", page),
    ...["/login", "/callback", "/auth/authorize", "/:app/login", "/:app/callback", "/system/session"].map((path) =>
      HttpRouter.add("GET", path as `/${string}`, navigate)
    )
  )
}
