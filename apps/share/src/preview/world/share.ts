/**
 * The Share world: the owner's links and what they open, the uploads in flight and what recipients sent back. It is
 * built from the cast and the tab's fixed `now`, and stays plain data so replay can compare it.
 * @stability unstable
 * @since 0.0.1
 */
import type { ShareAction } from "@envoyos/protocol/Sharing"

import type { Cast, Kind } from "../cast.ts"

/**
 * One link as the server holds it. `session` is the share session redemption hands out. `previewFails` and
 * `refusesUploads` are the panel's switches for a failing preview and a scanner that refuses every file.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Link {
  readonly id: string
  readonly label: string
  readonly kind: Kind
  readonly target: string
  readonly fragment: string
  readonly session: string
  readonly actions: ReadonlyArray<typeof ShareAction.Type>
  readonly live: boolean
  readonly passphrase: string | null
  readonly expiresAt: number
  readonly status: "active" | "expired" | "revoked"
  readonly previewFails: boolean
  readonly refusesUploads: boolean
  readonly opened: number
}

/**
 * One stored file. `content` is its text; `bytes` is its UTF-8 length.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface StoredFile {
  readonly id: string
  readonly name: string
  readonly mediaType: string
  readonly content: string
  readonly bytes: number
  readonly collectionId: string | null
  readonly createdAt: number
}

/**
 * One revision of a document, newest last in `Document.revisions`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Revision {
  readonly revision: string
  readonly content: string
}

/**
 * A shared document.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Document {
  readonly id: string
  readonly title: string
  readonly revisions: ReadonlyArray<Revision>
}

/**
 * A shared text.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Text {
  readonly id: string
  readonly content: string
}

/**
 * A resumable upload through a drop link. `received` lists the part numbers the part sink accepted.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Transfer {
  readonly id: string
  readonly objectId: string
  readonly linkId: string
  readonly key: string
  readonly name: string
  readonly mediaType: string
  readonly bytes: number
  readonly sha256: string
  readonly partSize: number
  readonly received: ReadonlyArray<number>
  readonly state: "pending" | "completed" | "failed" | "expired" | "aborted"
  readonly expiresAt: number
}

/**
 * What a recipient sent the owner: a comment on a document revision, a text through a note link or a file through a
 * drop.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Sent {
  readonly id: string
  readonly linkId: string
  readonly kind: "comment" | "text" | "file"
  readonly content: string
  readonly revision: string | null
}

/**
 * The world. `cookie` is the share session the browser would hold as `__Host-resource` after redeeming a file or
 * collection link; storage reads without `x-share` use it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface World {
  readonly now: number
  readonly links: ReadonlyArray<Link>
  readonly files: ReadonlyArray<StoredFile>
  readonly documents: ReadonlyArray<Document>
  readonly texts: ReadonlyArray<Text>
  readonly uploads: ReadonlyArray<Transfer>
  readonly sent: ReadonlyArray<Sent>
  readonly cookie: string | null
}

const week = 7 * 24 * 60 * 60 * 1000

/**
 * The revision id of a document's `n`th version, as 64 hex characters.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const revisionOf = (document: number, n: number) => (document * 1000 + n + 1).toString(16).padStart(64, "0")

/**
 * The bytes `text` takes in UTF-8.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const byteLength = (text: string) => new TextEncoder().encode(text).length

/**
 * Build a scenario's world from its cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeWorld = (cast: Cast, now: number): World => ({
  now,
  links: cast.links.map((link, index) => ({
    id: link.id,
    label: link.label,
    kind: link.kind,
    target: link.target,
    // A link share's fragment: the share id, then a 43-character token.
    fragment: "00000000-0000-4000-8000-" + String(index + 1).padStart(12, "0") + "." +
      ("preview-" + link.id).replaceAll(/[^\w-]/g, "-").padEnd(43, "0").slice(0, 43),
    session: "preview-share-session-" + link.id,
    actions: link.actions,
    live: link.live ?? false,
    passphrase: link.passphrase ?? null,
    expiresAt: now + (link.expiresIn ?? week),
    status: link.status ?? "active",
    previewFails: false,
    refusesUploads: false,
    opened: 0
  })),
  files: cast.files.map((file, index) => ({
    id: file.id,
    name: file.name,
    mediaType: file.mediaType,
    content: file.content,
    bytes: byteLength(file.content),
    collectionId: file.collectionId ?? null,
    createdAt: now - (index + 1) * 3_600_000
  })),
  documents: cast.documents.map((document, index) => ({
    id: document.id,
    title: document.title,
    revisions: [{ revision: revisionOf(index, 0), content: document.content }]
  })),
  texts: cast.texts,
  uploads: [],
  sent: [],
  cookie: null
})

/**
 * Whether `link` still admits its recipient at `now`.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isOpen = (link: Link, now: number) => link.status === "active" && link.expiresAt > now

/**
 * The link with `id`.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const linkOf = (world: World, id: string) => world.links.find((link) => link.id === id)

/**
 * The current revision of the document `id`.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const currentRevision = (world: World, id: string) =>
  world.documents.find((document) => document.id === id)?.revisions.at(-1)
