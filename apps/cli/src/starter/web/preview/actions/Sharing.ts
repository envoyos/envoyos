/**
 * The generated `web/src/preview/actions/sharing.ts`: the pure transitions of the links slice.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/actions/sharing.ts`.
 * @internal
 */
export const sharingActions = `import * as Store from "@envoyos/preview/Store"
import { Missing } from "@envoyos/sdk/Errors"
import type { DocumentShares } from "@envoyos/sdk/Sharing"
import { Result } from "effect"

import { recordId } from "../cast.ts"
import type { World } from "../world/world.ts"

type Actions = (typeof DocumentShares.Type)[number]["actions"]

// Links belong to a note, so every link event names its note and refreshes that note's review.
const link = (note: string, name: string) => ({ resource: "note", id: note, name })

const findShare = (world: World, id: string) => world.shares.find((share) => share.id === id)

// The new link takes the next serial, so the handler finds it as \`recordId(world.serial)\`.
export const publishShare = Store.defineAction(
  "sharing.publish",
  (world: World, note: string, live: boolean, expiresAt: number, actions: Actions) => {
    if (!world.notes.some((current) => current.id === note)) return Result.fail(new Missing())

    const id = recordId(world.serial + 1)
    const share = { id, note, live, expiresAt, uses: 0, actions, comments: [] }

    return Store.change(
      { ...world, serial: world.serial + 1, shares: [...world.shares, share] },
      link(note, "share.published")
    )
  }
)

export const revokeShare = Store.defineAction("sharing.revoke", (world: World, id: string) => {
  const share = findShare(world, id)
  if (!share) return Result.fail(new Missing())

  return Store.change(
    { ...world, shares: world.shares.filter((current) => current.id !== id) },
    link(share.note, "share.revoked")
  )
})

// A recipient's comment arrives on the link, as Share would deliver it.
export const commentOnShare = Store.defineAction("sharing.comment", (world: World, id: string, comment: string) => {
  const share = findShare(world, id)
  if (!share) return Result.fail(new Missing())

  return Store.change(
    {
      ...world,
      shares: world.shares.map((current) =>
        current.id === id ? { ...current, uses: current.uses + 1, comments: [...current.comments, comment] } : current
      )
    },
    link(share.note, "share.commented")
  )
})

export const sharingActions = [publishShare, revokeShare, commentOnShare]
`
