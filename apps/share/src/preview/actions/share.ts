/**
 * Every change to the Share world. The server's writes and the panel use the same actions, so both replay after a
 * reload. Each is pure: ids come from the world, and time from `world.now`.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Conflict, Forbidden, Missing } from "@envoyos/sdk/Errors"
import * as Result from "effect/Result"

import { uuid } from "../cast.ts"
import { currentRevision, type Link, linkOf, revisionOf, type Transfer, type World } from "../world/share.ts"

// A link accepts this many comments or texts, as the server does.
const sentLimit = 10

// Small parts, so even a short file uploads in several steps that a reviewer can pause between.
const parts = 8

const day = 24 * 60 * 60 * 1000

const withLink = (world: World, id: string, update: (link: Link) => Link): World => ({
  ...world,
  links: world.links.map((link) => link.id === id ? update(link) : link)
})

const withUpload = (world: World, id: string, update: (upload: Transfer) => Transfer): World => ({
  ...world,
  uploads: world.uploads.map((upload) => upload.id === id ? update(upload) : upload)
})

const activeLink = (world: World, id: string): Result.Result<Link, Missing | Conflict> => {
  const link = linkOf(world, id)
  if (!link) return Result.fail(new Missing({}))
  if (link.status !== "active") return Result.fail(new Conflict({}))

  return Result.succeed(link)
}

const linkEvent = (id: string, name: string) => ({ resource: "link", id, name })

/**
 * The recipient redeemed `linkId`. A file or collection link sets the browser's resource cookie, so storage reads
 * without `x-share` still name the session.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const redeem = Store.defineAction(
  "share.redeem",
  (world: World, linkId: string) =>
    Result.flatMap(activeLink(world, linkId), (link) =>
      Store.change(
        {
          ...withLink(world, linkId, (current) => ({ ...current, opened: current.opened + 1 })),
          cookie: link.kind === "file" || link.kind === "collection" ? link.session : world.cookie
        },
        { resource: "redemption", id: linkId, name: "share.redeemed" }
      ))
)

/**
 * The owner's expiry passes for `linkId`. The next request on its session is refused.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const expire = Store.defineAction(
  "share.expire",
  (world: World, linkId: string) =>
    Result.flatMap(activeLink(world, linkId), () =>
      Store.change(
        withLink(world, linkId, (link) => ({ ...link, status: "expired" })),
        linkEvent(linkId, "share.expired")
      ))
)

/**
 * The owner revokes `linkId`. The next request on its session is refused.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const revoke = Store.defineAction(
  "share.revoke",
  (world: World, linkId: string) =>
    Result.flatMap(activeLink(world, linkId), () =>
      Store.change(
        withLink(world, linkId, (link) => ({ ...link, status: "revoked" })),
        linkEvent(linkId, "share.revoked")
      ))
)

/**
 * Make the preview of `linkId` fail, or load again. Downloads still work, so the screen keeps its item.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const failPreview = Store.defineAction(
  "share.failPreview",
  (world: World, linkId: string, fails: boolean) =>
    linkOf(world, linkId)
      ? Store.change(
        withLink(world, linkId, (link) => ({ ...link, previewFails: fails })),
        linkEvent(linkId, fails ? "share.previewFailing" : "share.previewRestored")
      )
      : Result.fail(new Missing({}))
)

/**
 * Make the scanner refuse every file sent through the drop `linkId`, or accept them again.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const refuseUploads = Store.defineAction(
  "share.refuseUploads",
  (world: World, linkId: string, refuses: boolean) =>
    linkOf(world, linkId)?.kind === "drop"
      ? Store.change(
        withLink(world, linkId, (link) => ({ ...link, refusesUploads: refuses })),
        linkEvent(linkId, refuses ? "share.scannerRefusing" : "share.scannerAccepting")
      )
      : Result.fail(new Missing({}))
)

/**
 * The owner edits the document `documentId`: a new revision with one more paragraph.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const updateDocument = Store.defineAction("share.updateDocument", (world: World, documentId: string) => {
  const index = world.documents.findIndex((document) => document.id === documentId)
  const document = world.documents[index]
  if (!document) return Result.fail(new Missing({}))

  const count = document.revisions.length
  const latest = document.revisions.at(-1)!
  const revision = {
    revision: revisionOf(index, count),
    content: latest.content + "\n\nUpdate " + count + ": the owner changed this document."
  }

  return Store.change(
    {
      ...world,
      documents: world.documents.map((current) =>
        current.id === documentId ? { ...current, revisions: [...current.revisions, revision] } : current
      )
    },
    { resource: "document", id: documentId, name: "document.updated" }
  )
})

const send = (
  world: World,
  linkId: string,
  sent: Omit<World["sent"][number], "id" | "linkId">
): Result.Result<World, Forbidden> => {
  if (world.sent.filter((entry) => entry.linkId === linkId).length >= sentLimit) {
    return Result.fail(new Forbidden({}))
  }

  return Result.succeed({ ...world, sent: [...world.sent, { id: uuid(1000 + world.sent.length), linkId, ...sent }] })
}

/**
 * The recipient comments on `revision` of the document `linkId` opens. A stale revision is a `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const comment = Store.defineAction(
  "share.comment",
  (world: World, linkId: string, revision: string, content: string) =>
    Result.flatMap(activeLink(world, linkId), (link): Result.Result<Store.Change<World>, Conflict | Forbidden> => {
      if (currentRevision(world, link.target)?.revision !== revision) return Result.fail(new Conflict({}))

      return Result.flatMap(
        send(world, linkId, { kind: "comment", content, revision }),
        (next) => Store.change(next, { resource: "comment", id: linkId, name: "share.commented" })
      )
    })
)

/**
 * The recipient sends `content` through the note link `linkId`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const sendText = Store.defineAction(
  "share.sendText",
  (world: World, linkId: string, content: string) =>
    Result.flatMap(activeLink(world, linkId), () =>
      Result.flatMap(
        send(world, linkId, { kind: "text", content, revision: null }),
        (next) => Store.change(next, { resource: "upload", id: linkId, name: "share.textSent" })
      ))
)

/**
 * Reserve an upload through the drop `linkId`. The reservation splits the file into a few small parts.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const startUpload = Store.defineAction(
  "share.startUpload",
  (world: World, linkId: string, key: string, name: string, mediaType: string, bytes: number, sha256: string) =>
    Result.flatMap(activeLink(world, linkId), () => {
      const upload: Transfer = {
        id: uuid(2000 + world.uploads.length),
        objectId: uuid(3000 + world.uploads.length),
        linkId,
        key,
        name,
        mediaType,
        bytes,
        sha256,
        partSize: Math.max(1, Math.ceil(bytes / parts)),
        received: [],
        state: "pending",
        expiresAt: world.now + day
      }

      return Store.change(
        { ...world, uploads: [...world.uploads, upload] },
        { resource: "upload", id: upload.id, name: "upload.started" }
      )
    })
)

const pending = (world: World, id: string): Result.Result<Transfer, Missing | Conflict> => {
  const upload = world.uploads.find((candidate) => candidate.id === id)
  if (!upload) return Result.fail(new Missing({}))
  if (upload.state !== "pending") return Result.fail(new Conflict({}))

  return Result.succeed(upload)
}

/**
 * The part sink accepted part `number` of the upload `id`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const receivePart = Store.defineAction(
  "share.receivePart",
  (world: World, id: string, number: number) =>
    Result.flatMap(pending(world, id), (upload) =>
      Store.change(
        withUpload(world, id, (current) => ({
          ...current,
          received: upload.received.includes(number) ? current.received : [...current.received, number]
        })),
        { resource: "upload", id, name: "upload.part" }
      ))
)

/**
 * Verify the upload `id`: the owner receives the file.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const completeUpload = Store.defineAction(
  "share.completeUpload",
  (world: World, id: string) =>
    Result.flatMap(pending(world, id), (upload) =>
      Store.change(
        {
          ...withUpload(world, id, (current) => ({ ...current, state: "completed" })),
          sent: [
            ...world.sent,
            {
              id: uuid(1000 + world.sent.length),
              linkId: upload.linkId,
              kind: "file" as const,
              content: upload.name,
              revision: null
            }
          ]
        },
        { resource: "upload", id, name: "upload.completed" }
      ))
)

/**
 * The scanner refused the upload `id`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const failUpload = Store.defineAction(
  "share.failUpload",
  (world: World, id: string) =>
    Result.flatMap(pending(world, id), () =>
      Store.change(
        withUpload(world, id, (current) => ({ ...current, state: "failed" })),
        { resource: "upload", id, name: "upload.failed" }
      ))
)

/**
 * The recipient discarded the upload `id`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const abortUpload = Store.defineAction(
  "share.abortUpload",
  (world: World, id: string) =>
    Result.flatMap(pending(world, id), () =>
      Store.change(
        withUpload(world, id, (current) => ({ ...current, state: "aborted" })),
        { resource: "upload", id, name: "upload.aborted" }
      ))
)

/**
 * Every Share action, for the store.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const actions = [
  redeem,
  expire,
  revoke,
  failPreview,
  refuseUploads,
  updateDocument,
  comment,
  sendText,
  startUpload,
  receivePart,
  completeUpload,
  failUpload,
  abortUpload
]
