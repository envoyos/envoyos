/**
 * The generated `web/src/preview/world/sharing.ts`: the links slice of the preview's world.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/world/sharing.ts`.
 * @internal
 */
export const sharingWorld = `import type { DocumentShares } from "@envoyos/sdk/Sharing"

import { type Cast, recordId } from "../cast.ts"

export type StoredShare = (typeof DocumentShares.Type)[number] & { readonly note: string }

export interface SharingSlice {
  readonly shares: ReadonlyArray<StoredShare>
}

// How long a link the panel creates stays open.
export const linkLifetime = 7 * 24 * 60 * 60 * 1000

export const makeSharing = (cast: Cast, now: number): SharingSlice => ({
  shares: cast.shares.map(({ serial, note, comments }) => ({
    id: recordId(serial),
    note: recordId(note),
    live: false,
    expiresAt: now + linkLifetime,
    uses: comments.length,
    actions: ["preview", "comment"],
    comments
  }))
})

export const sharesOf = (slice: SharingSlice, note: string) =>
  slice.shares.filter((share) => share.note === note).map(({ note: _, ...share }) => share)

// The server signs SHA-256 of the same text. Actions must stay pure and synchronous, so preview folds the text into
// a digest of the same shape instead.
export const revisionOf = (title: string, content: string) => {
  const text = JSON.stringify([title, content])
  let digest = ""

  for (let round = 0; round < 8; round++) {
    let hash = 0x811c9dc5 ^ round
    for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
    digest += (hash >>> 0).toString(16).padStart(8, "0")
  }

  return digest
}
`
