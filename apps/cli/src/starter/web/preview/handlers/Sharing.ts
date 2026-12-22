/**
 * The generated `web/src/preview/handlers/sharing.ts`: the `sharing` group served from the preview's world.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/handlers/sharing.ts`.
 * @internal
 */
export const sharingHandlers = `import * as Store from "@envoyos/preview/Store"
import { Conflict, Forbidden, Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { Api } from "../../../../shared/Api.ts"
import { publishShare, revokeShare } from "../actions/sharing.ts"
import { recordId } from "../cast.ts"
import { revisionOf, sharesOf } from "../world/sharing.ts"
import type { World } from "../world/world.ts"
import { access } from "./access.ts"

// Only the owner shares, and only private notes, as server/Sharing.ts allows.
const privateNote = Effect.fnUntraced(function*(id: string) {
  const { owner, name } = yield* access
  if (!owner || name !== "_private") return yield* new Forbidden()

  const current = yield* Store.read<World>()
  const note = current.notes.find((candidate) => candidate.id === id && candidate.workspace === name)
  if (!note) return yield* new Missing()

  const view = { revision: revisionOf(note.title, note.content), title: note.title, content: note.content }
  return { view, shares: sharesOf(current, id) }
})

export const sharingGroup = HttpApiBuilder.group(Api, "sharing", (handlers) =>
  handlers.handleAll({
    review: ({ params }) => privateNote(params.id),
    publish: Effect.fnUntraced(function*({ params, payload }) {
      const { view } = yield* privateNote(params.id)
      if (view.revision !== payload.revision) return yield* new Conflict()

      const { expiresAt, live = false, actions = ["preview"] } = payload.options
      const next = yield* Store.act(publishShare, params.id, live, expiresAt, actions)
      const id = recordId(next.serial)

      // Share never opens in preview, so the link only has to look like one.
      return { id, url: "https://share.preview.invalid/" + id + "#preview" }
    }),
    revoke: Effect.fnUntraced(function*({ params }) {
      yield* privateNote(params.id)
      yield* Store.act(revokeShare, params.share)

      return { id: params.share }
    })
  }))
`
