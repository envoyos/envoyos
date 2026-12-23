/**
 * Redemption and access, served from the world. A refused redemption answers `Forbidden`, as the host does for an
 * unknown, expired or revoked link and for a wrong passphrase. Comments and texts run the same actions as the panel.
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentGrant } from "@envoyos/api/Security"
import * as Store from "@envoyos/preview/Store"
import { Conflict, Forbidden, Invalid, Unavailable } from "@envoyos/sdk/Errors"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"

import { comment, redeem, sendText } from "../actions/share.ts"
import { isOpen, linkOf, type World } from "../world/share.ts"
import { ShareApi } from "./api.ts"
import { checkOf, grantOf, readOf } from "./fixtures.ts"

const world = Store.read<World>()

const receipt = (next: World) => ({ id: next.sent.at(-1)!.id, uploaded: true as const })

/**
 * The `identityShare` group.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const links = HttpApiBuilder.group(ShareApi, "identityShare", (handlers) =>
  handlers.handleAll({
    "share-redeem": Effect.fnUntraced(function*({ payload }) {
      const now = yield* Clock.currentTimeMillis
      const link = (yield* world).links.find((candidate) => candidate.fragment === payload.fragment)

      if (!link || !isOpen(link, now) || (link.passphrase ?? undefined) !== payload.passphrase) {
        return yield* new Forbidden({})
      }

      return grantOf(yield* Store.act(redeem, link.id), link)
    }),
    "share-access": Effect.fnUntraced(function*({ payload }) {
      const grant = yield* CurrentGrant
      const current = yield* world
      const link = linkOf(current, grant.id)!

      if ("check" in payload) return checkOf(current, link)
      if (!link.actions.includes(payload.action)) return yield* new Forbidden({})

      if (payload.action === "preview" || payload.action === "download") {
        if (payload.action === "preview" && link.previewFails) return yield* new Unavailable({})

        return readOf(current, link) ?? (yield* new Forbidden({}))
      }

      // Core refuses empty text, a NUL anywhere, and a comment of only white space. A blank note is accepted.
      const content = payload.content
      if (!content || content.includes("\0") || payload.action === "comment" && !content.trim()) {
        return yield* new Invalid({ field: "content" })
      }

      if (payload.action === "comment") {
        if (link.kind !== "document") return yield* new Forbidden({})
        if (!payload.revision) return yield* new Conflict({})

        return receipt(yield* Store.act(comment, link.id, payload.revision, content))
      }

      if (link.kind !== "note") return yield* new Forbidden({})

      return receipt(yield* Store.act(sendText, link.id, content))
    })
  }))
