/**
 * Round-trip private wallpaper packages against PostgreSQL and the object store.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpServer } from "@effect/platform-node"
import { assert } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { pack } from "@envoyos/protocol/WallpaperArchive"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { usage } from "@envoyos/storage/uploads/Quota"
import { quotas } from "@envoyos/storage/uploads/Schema"
import { Clock, Effect, Layer } from "effect"
import { HttpBody, HttpClient, HttpRouter, HttpServer } from "effect/http"
import { randomUUID } from "node:crypto"

import { wallpaperTransfers } from "../../src/modules/storage/Wallpapers.ts"
import { Postgres } from "../setup/Postgres.ts"

/** @internal */
export const wallpaperStorage = Effect.gen(function*() {
  const { runtime } = yield* Postgres
  const server = HttpRouter.serve(wallpaperTransfers([]), { disableListenLog: true, disableLogger: true }).pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(runtime)
  )

  yield* Effect.gen(function*() {
    const db = yield* Database
    const client = yield* HttpClient.HttpClient
    const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
    const now = yield* Clock.currentTimeMillis
    const identify = Effect.fnUntraced(function*(subject: string) {
      const token = randomUUID()
      const [family] = yield* db.insert(families).values({
        subject,
        digest: randomUUID(),
        kind: "owner",
        verified: now,
        expires: now + 600000
      }).returning()

      yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

      return {
        host,
        origin: "https://home.example.test",
        cookie: appCookie("system") + "=" + token,
        "x-csrf": proof(token, "system")
      }
    })

    const owner = OwnerId.make(randomUUID())
    const headers = yield* identify(owner)
    const other = yield* identify(randomUUID())
    const bytes = pack({ "index.html": new TextEncoder().encode("Hello") }, "Sample")
    const body = HttpBody.uint8Array(bytes, "application/zip")
    const path = "/system/wallpapers"
    const totals = db.transaction((tx) => usage(tx, "system", owner))

    yield* db.insert(quotas).values({ app: "system", owner, limitBytes: bytes.length })

    const forged = yield* client.post(path, { body, headers: { ...headers, "x-csrf": "invalid" } })
    assert.strictEqual(forged.status, 401)

    const stored = yield* client.post(path, { headers, body })
    assert.strictEqual(stored.status, 201)
    assert.strictEqual((yield* totals).stored, bytes.length)
    assert.strictEqual((yield* client.post(path, { headers, body })).status, 507)

    const { id } = (yield* stored.json) as { id: string }
    const read = path + "?id=" + id
    const remove = path + "/remove?id=" + id

    assert.strictEqual((yield* client.get(read, { headers: other })).status, 404)
    assert.strictEqual((yield* client.post(remove, { headers: other })).status, 204)

    const secondDevice = yield* identify(owner)
    const result = yield* client.get(read, { headers: secondDevice })

    assert.strictEqual(result.status, 200)
    assert.strictEqual(result.headers["content-type"], "application/zip")
    assert.deepStrictEqual(new Uint8Array(yield* result.arrayBuffer), bytes)

    assert.strictEqual((yield* client.post(remove, { headers })).status, 204)
    assert.strictEqual((yield* totals).stored, 0)
    assert.strictEqual((yield* client.get(read, { headers })).status, 404)
  }).pipe(Effect.provide(server))
})
