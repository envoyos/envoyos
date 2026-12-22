/**
 * Public file discovery with explicit listing consent.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/api/Contract"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { ShareId } from "@envoyos/sdk/Identifiers"
import type { Provider } from "@envoyos/search/Providers"
import { shares } from "@envoyos/sharing/Schema"
import { fingerprint } from "@envoyos/storage/Objects"
import { objects } from "@envoyos/storage/uploads/Schema"
import { and, arrayContains, eq, gt, inArray, isNull, or } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

const isShareId = Schema.is(ShareId)

/**
 * Resolves opted-in preview grants and rechecks current file availability.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function publicFiles(app: string): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, ids?: ReadonlyArray<string>) {
    // Public file rows are keyed by share. A cursor or ID that is not a share ID matches nothing.
    const keys = ids?.filter(isShareId)
    if (after !== undefined && !isShareId(after) || keys?.length === 0) return []
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis

    const files = yield* db.select({
      share: shares.id,
      version: shares.version,
      id: objects.id,
      name: objects.name,
      bytes: objects.bytes,
      mediaType: objects.mediaType,
      sha256: objects.sha256
    }).from(shares).innerJoin(objects, eq(shares.resourceId, objects.id)).where(and(
      eq(shares.app, app),
      eq(objects.app, app),
      eq(shares.resourceType, "file"),
      eq(shares.audience, "public"),
      eq(shares.indexPublic, true),
      arrayContains(shares.actions, ["preview"]),
      isNull(shares.limit),
      isNull(shares.revokedAt),
      gt(shares.expiresAt, now),
      isNull(objects.deletedAt),
      or(isNull(objects.expiresAt), gt(objects.expiresAt, now)),
      after ? gt(shares.id, after) : undefined,
      keys ? inArray(shares.id, keys) : undefined
    )).orderBy(shares.id).limit(limit)

    return files.map((file) => {
      const deleted = sha256Base64Url(fingerprint(file)) !== file.version
      return { owner: "public", id: file.share, title: deleted ? "" : file.name, text: "", revision: 1, deleted }
    })
  })

  return {
    app,
    kind: "public-file",
    route: "/" + app + "/share",
    enumerate: rows,
    load: (id) => rows(undefined, 1, [id]),
    resolveMany: Effect.fnUntraced(function*(viewer, ids) {
      const wanted = viewer.audience === "public" ? ids.filter(Schema.is(Uuid)) : []
      if (!wanted.length) return new Map()

      return new Map((yield* rows(undefined, wanted.length, wanted)).map((row) => [row.id, row]))
    })
  }
}
