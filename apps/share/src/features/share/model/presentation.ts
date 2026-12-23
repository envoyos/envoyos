/**
 * Recipient-facing copy and display rules. Nothing here reads the page.
 * @stability unstable
 * @since 0.0.1
 */
import { identity } from "@envoyos/react-host/IdentityMark"
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"

import type { ShareState } from "./shareState.ts"

// Recipients have no clock or locale setting, so the page's messages use the same defaults as `useFormat`.
const format = makeFormat(defaultFormatSettings)

/** The server's buffered scan limit, `processingLimit` in `@envoyos/storage/Contract`. @internal */
export const scanLimit = 16 * 1024 ** 2

/**
 * The recipient message for a failed upload.
 * @internal
 */
export function uploadFailure(code: string | undefined) {
  if (code === "PayloadTooLarge") return "This file is larger than the " + format.bytes(scanLimit) + " scan limit."

  return "Upload failed. Check your link and file, then try again."
}

/** The kind of inline preview a shared file gets. @internal */
export function mediaKind(mediaType: string) {
  if (/^image\/(png|jpeg|gif|webp|avif)$/.test(mediaType)) return "image"
  if (mediaType.startsWith("audio/")) return "audio"
  if (mediaType.startsWith("video/")) return "video"

  return undefined
}

/** The link that previews a shared file, or downloads it when `download` is true. @internal */
export function fileUrl(id: string, download: boolean) {
  return "/storage/objects/" + encodeURIComponent(id) + "/content" + (download ? "?download=1" : "")
}

/**
 * The file name for a text download: the document title without characters that file systems refuse, cut to 100
 * characters, with `.txt`. A text share has no title, and a title with nothing usable left, become `shared.txt`.
 * @internal
 */
export function downloadName(title: string | undefined) {
  const name = (title ?? "")
    .replace(/[\p{Cc}/\\:*?"<>|]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 100)
    .trim()

  return (name || "shared") + ".txt"
}

/** The installation's limit for inline text previews, in bytes. @internal */
export const textPreviewBytes = identity?.defaults?.textPreviewBytes ?? 65536

/** Whether a shared file previews inline as text. `limit` is the installation's text preview limit in bytes. @internal */
export function previewsAsText(file: { mediaType: string; bytes: number }, limit: number) {
  return file.mediaType === "text/plain" && limit > 0 && file.bytes <= limit
}

/** The status line for a screen state, or `undefined` when the latest action's notice should show. @internal */
export function stateMessage(state: ShareState, draft: boolean) {
  switch (state._tag) {
    case "NoKey":
      return "Open your original share link. If you just signed in, return to the original tab."
    case "NeedsPassphrase":
    case "WrongPassphrase":
      return state.attempts > 0
        ? "Couldn’t open this link. Check the passphrase, sign in if invited, or ask the owner for a new link."
        : undefined
    case "Checking":
      return "Opening shared item…"
    case "Ready":
      return state.loading && state.item._tag !== "Drop" ? "Loading preview…" : undefined
    case "PreviewFailed":
      return "Couldn’t load this preview. Check your connection or ask for a new link."
    case "Updated":
      return draft
        ? "The owner updated the document. Check your comment before sending."
        : "The owner updated the document."
    case "Unverified":
      return "Couldn’t verify access. Check your connection and try again."
    case "Expired":
      return state.reason === "session"
        ? "Your session ended after a while without use. Open the original link again to continue."
        : state.reason === "left"
        ? "The preview closed when you left the page. Open the original link again to continue."
        : "This link no longer gives access. Ask the owner for a new link."
    case "Uploading": {
      const { phase, transferred, total } = state.progress

      return phase === "preparing"
        ? "Preparing upload…"
        : phase === "hashing"
        ? "Checking file…"
        : phase === "uploading"
        ? "Uploading " + format.percent(Math.floor(transferred / total * 100) / 100)
        : "Verifying file…"
    }
    case "UploadPaused":
      return "Upload paused. Resume with the same file or discard it."
    case "Uploaded":
      return "File sent."
    case "CommentSent":
      return "Comment sent."
  }
}
