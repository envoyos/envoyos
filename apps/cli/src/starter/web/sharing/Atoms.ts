/**
 * The generated `web/src/features/sharing/atoms/sharing.ts`: the owner's review of one note's links.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `atoms/sharing.ts` of the sharing feature.
 * @internal
 */
export const sharingAtoms = `import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import type { Publish } from "../../../../../shared/Api.ts"
import { NotesApiClient } from "../../../lib/api.ts"
import { endpointWrite } from "../../../lib/endpointWrite.ts"

const shareKeys = (note: string) => ["shares:" + note]

export const reviewAtom = Atom.family((note: string) =>
  NotesApiClient.query("sharing", "review", { params: { id: note }, reactivityKeys: shareKeys(note) })
)

export const publishShare = Atom.family((note: string) =>
  NotesApiClient.runtime.fn<typeof Publish.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* NotesApiClient

      return yield* client.sharing.publish({ params: { id: note }, payload }).pipe(endpointWrite(shareKeys(note)))
    })
  ).pipe(Atom.setIdleTTL(0))
)

// One entry per link, so revoking one link never shows another as pending.
export const revokeShare = Atom.family((share: string) =>
  NotesApiClient.runtime.fn<{ readonly note: string }>()(
    Effect.fnUntraced(function*({ note }) {
      const client = yield* NotesApiClient

      return yield* client.sharing.revoke({ params: { id: note, share } }).pipe(endpointWrite(shareKeys(note)))
    })
  ).pipe(Atom.setIdleTTL(0))
)
`
