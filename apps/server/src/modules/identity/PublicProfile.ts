/**
 * Publish only the fields the owner chooses during initial enrollment.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { Invalid } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { eq, isNull, sql } from "drizzle-orm"
import { Clock, Effect, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { publicAsset } from "../processing/Delivery.ts"
import * as Images from "../processing/Images.ts"
import { publicPng } from "./BrandAssets.ts"

// Seconds a browser may keep a picture requested by its version.
const year = 31536000

const portrait = Schema.String.check(Schema.isMaxLength(48000), Schema.isPattern(/^\/9j\/[A-Za-z0-9+/]*={0,2}$/))

/**
 * Re-encodes an enrollment portrait as a 256-pixel PNG. Run it before the enrollment transaction, so the decode never
 * holds a pooled connection. Fails with `Invalid` on the `avatar` field for anything but a small, clean JPEG.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const decodePortrait = Effect.fnUntraced(function*(image: unknown) {
  const encoded = yield* Schema.decodeUnknownEffect(portrait)(image).pipe(
    Effect.mapError(() => new Invalid({ field: "avatar" }))
  )

  const sharp = yield* Images.sharp
  // Every codec refusal means the portrait is not a small, clean JPEG.
  const png = yield* Effect.tryPromise({
    try: () =>
      sharp(Buffer.from(encoded, "base64"), { limitInputPixels: 256 * 256, failOn: "warning" })
        .resize(256, 256).png().toBuffer(),
    catch: () => new Invalid({ field: "avatar" })
  })

  return png.toString("base64")
}, outside("portrait.decode"))

/**
 * Saves a portrait from `decodePortrait` in the enrollment transaction.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const savePortrait = Effect.fnUntraced(function*(subject: OwnerId, png: string) {
  const tx = yield* CurrentTransaction
  return yield* tx.update(owner).set({ avatar: png }).where(eq(owner.id, subject))
})

/**
 * Serve the installation's public name and square image without access to session or credential fields.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export function publicProfile(config: ServerConfig) {
  const { home, console: consoleOrigin } = config.branding.origins
  const read = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const origin = "https://" + request.headers.host

    if (origin !== home && origin !== consoleOrigin) return HttpServerResponse.empty({ status: 404 })

    if (config.role === "recovery") {
      return HttpServerResponse.jsonUnsafe(
        { name: null, image: null, setup: "recovery" },
        { headers: { "cache-control": "no-store" } }
      )
    }

    const db = yield* Database

    const url = new URL(request.url, home)

    if (url.pathname === "/public/owner.png") {
      const [row] = yield* db.select({ avatar: owner.avatar }).from(owner).where(isNull(owner.bootstrap))

      if (!row?.avatar) return HttpServerResponse.redirect("/assets/icon-512.png")
      const png = Buffer.from(row.avatar, "base64")
      return publicPng(
        { png, etag: "\"" + sha256Hex(png) + "\"" },
        request.headers["if-none-match"],
        url.searchParams.has("v") ? year : 300
      )
    }

    const [row] = yield* db.select({
      enrolled: isNull(owner.bootstrap),
      mode: owner.setupMode,
      expiresAt: owner.expiresAt,
      workspaceName: owner.workspaceName,
      photo: sql<string | null>`md5(${owner.avatar})`
    }).from(owner)

    const headers = { "cache-control": "no-store" }
    if (!row?.enrolled) {
      const remaining = Math.max(0, (row?.expiresAt ?? 0) - (yield* Clock.currentTimeMillis))
      const setup = row?.mode === "recovery"
        ? "recovery"
        : row?.mode !== "browser"
        ? "protected"
        : remaining
        ? "browser"
        : "expired"

      return HttpServerResponse.jsonUnsafe(
        { name: null, image: null, setup, ...(setup === "browser" && { remaining }) },
        { headers }
      )
    }

    // The picture's address changes with the picture, so browsers keep it instead of asking again on every visit.
    const image = row.photo ? (yield* publicAsset(home + "/public/owner.png")) + "?v=" + row.photo.slice(0, 12) : null

    return HttpServerResponse.jsonUnsafe({ name: row.workspaceName, image, setup: "complete" }, { headers })
  })

  return Layer.mergeAll(
    HttpRouter.add("GET", "/public/owner.png", read),
    HttpRouter.add("GET", "/public/owner.json", read)
  )
}
