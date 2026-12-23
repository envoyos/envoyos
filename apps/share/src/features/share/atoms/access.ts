/**
 * Reads and actions on a redeemed share: the preview, the access check, the text download, a text upload and a
 * comment. A refusal ends access for the page, so a revoked link stops showing its content.
 * @stability unstable
 * @since 0.0.1
 */
import { identityShare } from "@envoyos/api/IdentityShare"
import * as Endpoint from "@envoyos/client/Endpoint"
import { DocumentView, type ShareAccess, type SharedFile } from "@envoyos/protocol/Sharing"
import { identity } from "@envoyos/react-host/IdentityMark"
import { Effect, Schema } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { AsyncResult, Atom, type AtomRegistry } from "effect/reactivity"

import { downloadName, fileUrl, previewsAsText, textPreviewBytes } from "../model/presentation.ts"
import { type EndReason, grantedItem, Item } from "../model/shareState.ts"
import { redeemAtom } from "./redeem.ts"
import { exchange, shareRuntime, withSession } from "./shareRuntime.ts"

/**
 * Why access ended, once it has: the session ran out, the server refused the session, or the recipient left the page.
 * The first reason wins.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const endedAtom = Atom.make<EndReason | undefined>(undefined).pipe(Atom.keepAlive)

/**
 * When the share session ends unless it is used again, in Unix milliseconds. Each access check slides it, so the page
 * moves its end timer to the latest answer.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const sessionEndsAtom = Atom.make<number | undefined>(undefined).pipe(Atom.keepAlive)

/**
 * The newest file of a live file share, once an access check reports a replacement.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const currentFileAtom = Atom.make<typeof SharedFile.Type | undefined>(undefined).pipe(Atom.keepAlive)

/**
 * The document revision the recipient last acted on. The first preview sets it, and sending a comment moves it to the
 * revision the comment was written against.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const reviewedAtom = Atom.make<string | undefined>(undefined).pipe(Atom.keepAlive)

// A refusal after the session's end means the session ran out, which a hidden tab's throttled timer can report late.
const end = (registry: AtomRegistry.AtomRegistry) =>
  Effect.sync(() => {
    if (registry.get(endedAtom)) return

    const redeemed = registry.get(redeemAtom)
    const ends = registry.get(sessionEndsAtom) ??
      (AsyncResult.isSuccess(redeemed) ? redeemed.value.expiresAt : undefined)

    registry.set(endedAtom, ends !== undefined && Date.now() >= ends ? "session" : "revoked")
  })

const access = (
  registry: AtomRegistry.AtomRegistry,
  session: string,
  payload: typeof ShareAccess.Type,
  endOnRefusal = true
) =>
  exchange(Endpoint.make(identityShare.endpoints["share-access"], withSession(session))({ payload })).pipe(
    Effect.tapError((error) =>
      endOnRefusal && (error._tag === "Unauthorized" || error._tag === "Forbidden") ? end(registry) : Effect.void
    )
  )

// Storage answers Missing for an object or collection the share no longer covers.
const readable = (registry: AtomRegistry.AtomRegistry, response: HttpClientResponse.HttpClientResponse) =>
  Effect.andThen(
    [401, 403, 404].includes(response.status) ? end(registry) : Effect.void,
    HttpClientResponse.filterStatusOk(response)
  )

const storage = (registry: AtomRegistry.AtomRegistry, path: string) =>
  Effect.flatMap(HttpClient.HttpClient, (client) => client.get(new URL(path, location.origin))).pipe(
    Effect.flatMap((response) => readable(registry, response))
  )

const opened = Schema.decodeUnknownEffect(Schema.Struct({ content: Schema.String }))

const readDocument = Schema.decodeUnknownEffect(DocumentView)

const entries = Schema.decodeUnknownEffect(Schema.Struct({
  items: Schema.Array(Schema.Struct({ id: Schema.String.check(Schema.isUUID()), name: Schema.String })),
  next: Schema.NullOr(Schema.String)
}))

// Storage lists a collection a page at a time. The page shows every file, so it reads each page in turn.
const collectionEntries = Effect.fnUntraced(function*(registry: AtomRegistry.AtomRegistry, collection: string) {
  const files: Array<{ readonly id: string; readonly name: string }> = []
  let before: string | null = null

  do {
    const query: string = before ? "?before=" + encodeURIComponent(before) : ""
    const response = yield* storage(registry, "/storage/collections/" + collection + query)
    const page: Effect.Success<ReturnType<typeof entries>> = yield* entries(yield* response.json)

    files.push(...page.items)
    before = page.next
  } while (before !== null)

  return files
})

/**
 * The shared item with its preview. It waits for the redemption, reads only what the grant allows, and reloads when
 * a live share reports a new file. Refresh it to retry a failed preview.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const itemAtom = shareRuntime.atom(Effect.fnUntraced(function*(get) {
  const grant = yield* get.result(redeemAtom)
  const item = grantedItem(grant, get(currentFileAtom) ?? grant.file)
  const preview = grant.actions.includes("preview")
  const { registry } = get

  const read = Effect.gen(function*() {
    if (item._tag === "Collection") {
      const download = grant.actions.includes("download")

      return Item.Collection({
        entries: (yield* collectionEntries(registry, grant.collectionId ?? "")).map((entry) => ({
          name: entry.name,
          href: fileUrl(entry.id, download)
        }))
      })
    }

    if (!preview) return item

    if (item._tag === "File") {
      const { file } = item

      if (!previewsAsText(file, textPreviewBytes)) return item

      const response = yield* storage(registry, fileUrl(file.id, false))

      return Item.File({ file, text: yield* response.text })
    }

    if (item._tag === "Document") {
      const view = yield* access(registry, grant.session, { action: "preview" }).pipe(Effect.flatMap(readDocument))

      if (get.once(reviewedAtom) === undefined) get.set(reviewedAtom, view.revision)

      return Item.Document({ view })
    }

    if (item._tag === "Text") {
      const { content } = yield* access(registry, grant.session, { action: "preview" }).pipe(Effect.flatMap(opened))

      return Item.Text({ content })
    }

    return item
  })

  return yield* read.pipe(Effect.timeout(identity?.defaults?.sharePreviewTimeoutMs ?? 20000))
}))

/**
 * Check that the session still admits the recipient. A live share then follows the owner's new file or revision.
 * Only an existing session is checked: reopening the link could spend its final use.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const checkAtom = shareRuntime.fn<void>()(Effect.fnUntraced(function*(_, get) {
  const grant = yield* get.result(redeemAtom)
  const result = yield* access(get.registry, grant.session, { check: true })

  if (!("valid" in result)) return

  get.set(sessionEndsAtom, result.expiresAt)
  if (!grant.live) return

  const shown = get(currentFileAtom) ?? grant.file
  if (shown && result.file && result.file.id !== shown.id) get.set(currentFileAtom, result.file)

  const item = get(itemAtom)
  const revision = item._tag === "Success" && item.value._tag === "Document" ? item.value.view?.revision : undefined
  if (grant.document && revision && result.revision && result.revision !== revision) get.refresh(itemAtom)
})).pipe(Atom.keepAlive)

/**
 * Download the shared text or document as a plain text file named after the document title.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const downloadAtom = shareRuntime.fn<void>()(Effect.fnUntraced(function*(_, get) {
  const grant = yield* get.result(redeemAtom)
  const response = yield* access(get.registry, grant.session, { action: "download" })
  const { text, title } = grant.document
    ? yield* Effect.map(readDocument(response), (view) => ({
      text: view.title + "\n\n" + view.content,
      title: view.title
    }))
    : yield* Effect.map(opened(response), ({ content }) => ({ text: content, title: undefined }))

  const anchor = document.createElement("a")
  anchor.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }))
  anchor.download = downloadName(title)
  anchor.click()

  yield* Effect.sleep("1 second").pipe(Effect.ensuring(Effect.sync(() => URL.revokeObjectURL(anchor.href))))
}))

/**
 * Send text to the owner through an upload link.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const sendTextAtom = shareRuntime.fn<string>()(Effect.fnUntraced(function*(content, get) {
  const grant = yield* get.result(redeemAtom)

  yield* access(get.registry, grant.session, { action: "upload", content })
}))

/**
 * Comment on the document revision the recipient read. Success holds that revision. A refusal can be a revision
 * conflict while access remains valid, so it does not end access; it runs an access check instead, which reloads a
 * changed document.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const commentAtom = shareRuntime.fn<{ readonly content: string; readonly revision?: string | undefined }>()(
  Effect.fnUntraced(function*({ content, revision }, get) {
    const grant = yield* get.result(redeemAtom)

    if (revision) get.set(reviewedAtom, revision)

    yield* access(get.registry, grant.session, {
      action: "comment",
      content,
      ...(revision ? { revision } : {})
    }, false).pipe(Effect.tapError(() => Effect.sync(() => get.set(checkAtom, undefined))))

    return revision ?? ""
  })
)
