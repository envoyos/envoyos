/**
 * What the recipient sees, one tag per screen state. `deriveShareState` reads the link, the redemption, the opened
 * item, the access check and the upload, so live and preview render from the same values.
 * @stability unstable
 * @since 0.0.1
 */
import type { DocumentView, SharedFile, ShareGrant } from "@envoyos/protocol/Sharing"
import { Data } from "effect"
import { AsyncResult } from "effect/reactivity"

/**
 * The session and permissions a redeemed link granted.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Grant = typeof ShareGrant.Type

/**
 * One file of a shared collection, with the link that opens or downloads it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Entry {
  readonly name: string
  readonly href: string
}

/**
 * The shared item. Content that has not loaded yet is `undefined`. `text` is the inline preview of a small text file.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Item = Data.TaggedEnum<{
  File: { readonly file: typeof SharedFile.Type; readonly text?: string | undefined }
  Collection: { readonly entries?: ReadonlyArray<Entry> | undefined }
  Document: { readonly view?: typeof DocumentView.Type | undefined }
  Text: { readonly content?: string | undefined }
  Drop: {}
}>

/**
 * Constructors and matchers for {@link Item}.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const Item = Data.taggedEnum<Item>()

/**
 * How far a file upload has gone. `transferred` and `total` are bytes. `preparing` covers the time before the first
 * progress report.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Progress {
  readonly phase: "preparing" | "hashing" | "uploading" | "verifying"
  readonly transferred: number
  readonly total: number
}

/**
 * Why access ended. `session` is a session that ran out unused, `revoked` a request the server refused (the owner
 * withdrew or expired the link), and `left` a page the recipient navigated away from.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type EndReason = "session" | "revoked" | "left"

/**
 * The recipient's screen. `Ready`, `PreviewFailed`, `Updated`, `CommentSent` and `Unverified` keep the item so the
 * screen can still show it. `loading` is true while a preview read runs. `NeedsPassphrase` with attempts above zero
 * follows a redemption that failed for a reason other than a refusal.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ShareState = Data.TaggedEnum<{
  NoKey: {}
  NeedsPassphrase: { readonly attempts: number }
  Checking: {}
  WrongPassphrase: { readonly attempts: number }
  Ready: { readonly grant: Grant; readonly item: Item; readonly loading: boolean }
  PreviewFailed: { readonly grant: Grant; readonly item: Item }
  Updated: { readonly grant: Grant; readonly item: Item }
  Unverified: { readonly grant: Grant; readonly item: Item }
  Expired: { readonly reason: EndReason }
  Uploading: { readonly grant: Grant; readonly progress: Progress }
  UploadPaused: { readonly grant: Grant; readonly progress: Progress }
  Uploaded: { readonly grant: Grant }
  CommentSent: { readonly grant: Grant; readonly item: Item }
}>

/**
 * Constructors and matchers for {@link ShareState}.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const ShareState = Data.taggedEnum<ShareState>()

/**
 * The upload state of a drop link. `discard` offers to discard a saved checkpoint, `resume` labels the next send as a
 * resume, and `cleared` asks the picker to forget the chosen file.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Upload = Data.TaggedEnum<{
  Idle: {
    readonly notice?: string | undefined
    readonly discard: boolean
    readonly resume: boolean
    readonly cleared: boolean
  }
  Running: { readonly progress: Progress }
  Paused: { readonly progress: Progress }
  Sent: {}
}>

/**
 * Constructors and matchers for {@link Upload}.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const Upload = Data.taggedEnum<Upload>()

/**
 * The upload before the recipient sends anything.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const idleUpload: Upload = Upload.Idle({ discard: false, resume: false, cleared: false })

/**
 * The item a grant names before any preview has loaded. A live file share follows the newest file the access check
 * reported.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function grantedItem(grant: Grant, file = grant.file): Item {
  if (grant.collectionId) return Item.Collection({})
  if (file) return Item.File({ file })
  if (grant.drop && grant.dropId && grant.actions.includes("upload")) return Item.Drop()
  if (grant.document) return Item.Document({})

  return Item.Text({})
}

// The server answers these when the link, passphrase or invitation does not admit the recipient.
const refusals: ReadonlySet<string> = new Set(["Forbidden", "Unauthorized", "Missing"])

const refused = <E>(result: AsyncResult.Failure<unknown, E>) => {
  const error = AsyncResult.error(result)

  return error._tag === "Some" && typeof error.value === "object" && error.value !== null && "_tag" in error.value &&
    refusals.has(String(error.value._tag))
}

/**
 * Everything the screen state depends on. `ended` holds why access ended, once it has. `reviewed` is the document revision the recipient last acted on. `comment` is the result of the latest action
 * when that action was a comment, with the revision it was sent for. `verified` is false after an access check failed
 * for a reason other than a refusal.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ShareInputs {
  readonly fragment: boolean
  readonly ended?: EndReason | undefined
  readonly attempts: number
  readonly redeem: AsyncResult.AsyncResult<Grant, unknown>
  readonly item: AsyncResult.AsyncResult<Item, unknown>
  readonly file?: typeof SharedFile.Type | undefined
  readonly reviewed?: string | undefined
  readonly comment?: AsyncResult.AsyncResult<string, unknown> | undefined
  readonly verified: boolean
  readonly upload: Upload
}

/**
 * Derive the screen state. Expiry wins over everything, a link without a fragment cannot be redeemed, and a document
 * whose revision moved past the reviewed one is `Updated` until the recipient acts on it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function deriveShareState(inputs: ShareInputs): ShareState {
  const { redeem } = inputs

  if (inputs.ended) return ShareState.Expired({ reason: inputs.ended })

  if (!AsyncResult.isSuccess(redeem) || redeem.waiting) {
    if (redeem.waiting) return ShareState.Checking()
    if (!inputs.fragment) return ShareState.NoKey()
    if (AsyncResult.isFailure(redeem) && refused(redeem)) {
      return ShareState.WrongPassphrase({ attempts: inputs.attempts })
    }

    return ShareState.NeedsPassphrase({ attempts: inputs.attempts })
  }

  const grant = redeem.value
  const base = grantedItem(grant, inputs.file ?? grant.file)

  if (base._tag === "Drop") {
    const { upload } = inputs

    if (!inputs.verified) return ShareState.Unverified({ grant, item: base })
    if (upload._tag === "Running") return ShareState.Uploading({ grant, progress: upload.progress })
    if (upload._tag === "Paused") return ShareState.UploadPaused({ grant, progress: upload.progress })
    if (upload._tag === "Sent") return ShareState.Uploaded({ grant })

    return ShareState.Ready({ grant, item: base, loading: false })
  }

  const loaded = AsyncResult.isSuccess(inputs.item) ? inputs.item.value : undefined
  const item = loaded?._tag === base._tag && (base._tag !== "File" || loaded._tag === "File" && sameFile(loaded, base))
    ? loaded
    : base

  if (!inputs.verified) return ShareState.Unverified({ grant, item })
  if (AsyncResult.isFailure(inputs.item) && !inputs.item.waiting) return ShareState.PreviewFailed({ grant, item })

  if (item._tag === "Document" && item.view) {
    const { comment } = inputs
    const revision = item.view.revision

    if (inputs.reviewed !== undefined && inputs.reviewed !== revision) return ShareState.Updated({ grant, item })
    if (comment && AsyncResult.isSuccess(comment) && !comment.waiting && comment.value === revision) {
      return ShareState.CommentSent({ grant, item })
    }
  }

  return ShareState.Ready({ grant, item, loading: inputs.item.waiting || AsyncResult.isInitial(inputs.item) })
}

const sameFile = (loaded: Item & { _tag: "File" }, base: Item & { _tag: "File" }) => loaded.file.id === base.file.id
