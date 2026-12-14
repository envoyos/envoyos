/**
 * Publish only the fields the owner chooses during initial enrollment.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { type Call, denied } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { eq, isNotNull, isNull } from "drizzle-orm"
import { Effect, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import sharp from "sharp"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { publicAsset } from "../processing/Delivery.ts"
import { publicPng } from "./BrandAssets.ts"

const portrait = Schema.String.check(Schema.isMaxLength(48000), Schema.isPattern(/^\/9j\/[A-Za-z0-9+/]*={0,2}$/))

/**
 * Decode only after the bootstrap passkey was verified, inside the enrollment transaction.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const savePortrait = Effect.fnUntraced(function*(call: Call, subject: string, image: unknown) {
  const encoded = yield* Schema.decodeUnknownEffect(portrait)(image).pipe(Effect.catch(() => denied))

  const png = yield* Effect.tryPromise(() =>
    sharp(Buffer.from(encoded, "base64"), { limitInputPixels: 256 * 256, failOn: "warning" })
      .resize(256, 256).png().toBuffer()
  ).pipe(Effect.catch(() => denied))

  yield* call.tx.update(owner).set({ avatar: png.toString("base64") }).where(eq(owner.id, subject))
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

    const db = yield* Database

    if (request.url.split("?")[0] === "/public/owner.png") {
      const [row] = yield* db.select({ avatar: owner.avatar }).from(owner).where(isNull(owner.bootstrap))

      if (!row?.avatar) return HttpServerResponse.redirect("/assets/icon-512.png")
      const png = Buffer.from(row.avatar, "base64")
      return publicPng({ png, etag: "\"" + sha256Hex(png) + "\"" }, request.headers["if-none-match"], 300)
    }

    const [row] = yield* db.select({
      displayName: owner.displayName,
      photo: isNotNull(owner.avatar)
    }).from(owner).where(isNull(owner.bootstrap))

    const image = row?.photo ? yield* publicAsset(home + "/public/owner.png") : null

    return HttpServerResponse.jsonUnsafe({ name: row?.displayName ?? null, image })
  }).pipe(Effect.orDie)

  return Layer.mergeAll(
    HttpRouter.add("GET", "/public/owner.png", read),
    HttpRouter.add("GET", "/public/owner.json", read)
  )
}
