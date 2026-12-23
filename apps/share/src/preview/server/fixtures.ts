/**
 * What the share host answers, built from the world. The server answers with these functions, and the fixture test
 * encodes each one through its endpoint's success schema for every link of every scenario.
 * @stability unstable
 * @since 0.0.1
 */
import type { identityShare } from "@envoyos/api/IdentityShare"
import type { shareStorage } from "@envoyos/api/Storage"
import type * as Testing from "@envoyos/preview/Testing"
import type { DocumentView, SharedFile, ShareGrant } from "@envoyos/protocol/Sharing"
import type { ObjectId } from "@envoyos/sdk/Identifiers"
import type { Transfer as TransferSchema } from "@envoyos/sdk/Storage"

import { currentRevision, type Link, type StoredFile, type Transfer, type World } from "../world/share.ts"

const fileOf = (world: World, link: Link) => world.files.find((file) => file.id === link.target)

const shared = (file: StoredFile): typeof SharedFile.Type => ({
  id: file.id,
  name: file.name,
  bytes: file.bytes,
  mediaType: file.mediaType
})

/**
 * The grant redeeming `link` hands out.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const grantOf = (world: World, link: Link): typeof ShareGrant.Type => {
  const file = link.kind === "file" ? fileOf(world, link) : undefined

  return {
    session: link.session,
    actions: link.actions,
    expiresAt: link.expiresAt,
    ...(link.live ? { live: true } : {}),
    ...(file ? { file: shared(file) } : {}),
    ...(link.kind === "collection" ? { collectionId: link.target } : {}),
    ...(link.kind === "drop" ? { drop: true, dropId: link.target } : {}),
    ...(link.kind === "document" ? { document: true } : {})
  }
}

/**
 * The answer to an access check on `link`: the current document revision, or the current file of a live file share.
 * Core sends a file only for a live share, which follows the owner's newest file. Preview sessions last as long as
 * their link.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const checkOf = (world: World, link: Link) => {
  const file = link.kind === "file" && link.live ? fileOf(world, link) : undefined
  const revision = link.kind === "document" ? currentRevision(world, link.target)?.revision : undefined

  return {
    valid: true as const,
    expiresAt: link.expiresAt,
    ...(file ? { file: shared(file) } : {}),
    ...(revision ? { revision } : {})
  }
}

/**
 * What previewing or downloading `link` reads: the document's current revision or the text. `undefined` when the
 * link opens neither.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const readOf = (
  world: World,
  link: Link
): typeof DocumentView.Type | { readonly content: string } | undefined => {
  if (link.kind === "text") {
    const text = world.texts.find((candidate) => candidate.id === link.target)

    return text && { content: text.content }
  }
  if (link.kind !== "document") return undefined

  const document = world.documents.find((candidate) => candidate.id === link.target)
  const revision = document?.revisions.at(-1)

  return document && revision && { revision: revision.revision, title: document.title, content: revision.content }
}

/**
 * The files of the collection `id`, as storage lists them: one page, since a preview collection is small.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const collectionOf = (world: World, id: string) => ({
  items: world.files.filter((file) => file.collectionId === id).map((file) => ({
    id: file.id as ObjectId,
    name: file.name,
    mediaType: file.mediaType,
    bytes: file.bytes,
    sha256: "",
    rootId: file.id as ObjectId,
    version: 1,
    previousId: null,
    sourceId: null,
    variant: null,
    collectionId: id,
    createdAt: file.createdAt,
    expiresAt: null
  })),
  next: null
})

/**
 * The upload `upload` as the transfer endpoints report it.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const transferOf = (upload: Transfer): typeof TransferSchema.Type => ({
  id: upload.id,
  objectId: upload.objectId as ObjectId,
  partSize: upload.partSize,
  bytes: upload.bytes,
  sha256: upload.sha256,
  expiresAt: upload.expiresAt,
  state: upload.state,
  received: upload.received
})

type Fixtures = Testing.Fixtures<typeof identityShare | typeof shareStorage, World>

const linkIn = (world: World, id: string) => world.links.find((link) => link.id === id)!

/**
 * Every answer the server gives for the link `id`, one fixture set per answer, for the encode test.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const fixturesFor = (world: World, id: string): ReadonlyArray<Fixtures> => {
  const link = linkIn(world, id)
  const read = readOf(world, link)

  return [
    {
      identityShare: {
        "share-redeem": (current) => grantOf(current, linkIn(current, id)),
        "share-access": (current) => checkOf(current, linkIn(current, id))
      },
      ...(link.kind === "collection"
        ? { shareStorage: { collection: (current: World) => collectionOf(current, link.target) } }
        : {})
    },
    ...(read ? [{ identityShare: { "share-access": (current: World) => readOf(current, linkIn(current, id))! } }] : []),
    ...world.uploads.filter((upload) => upload.linkId === id).map((upload): Fixtures => ({
      shareStorage: { status: () => transferOf(upload), start: () => transferOf(upload) }
    }))
  ]
}
