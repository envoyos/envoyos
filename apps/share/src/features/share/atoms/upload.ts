/**
 * Resumable file uploads for a redeemed drop link. Pausing interrupts the transfer and keeps its checkpoint, so
 * sending the same file again resumes it.
 * @stability unstable
 * @since 0.0.1
 */
import {
  abortUpload,
  forgetUpload,
  pendingUpload,
  upload as sendFile,
  type UploadOptions
} from "@envoyos/client/Uploads"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { uploadFailure } from "../model/presentation.ts"
import { idleUpload, type Progress, Upload } from "../model/shareState.ts"
import { redeemAtom } from "./redeem.ts"
import { shareRuntime } from "./shareRuntime.ts"

/**
 * The state of the drop link's upload.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const uploadAtom = Atom.make<Upload>(idleUpload).pipe(Atom.keepAlive)

const options = Effect.fnUntraced(function*(get: Atom.FnContext, onProgress?: UploadOptions["onProgress"]) {
  const grant = yield* get.result(redeemAtom)

  const target: UploadOptions = {
    base: location.origin + "/storage",
    authorization: { share: grant.session },
    slot: grant.dropId ?? "",
    ...(onProgress ? { onProgress } : {})
  }

  return target
})

/**
 * Send one file, or resume its saved checkpoint. Write `Atom.Interrupt` to pause.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const sendFileAtom = shareRuntime.fn<File>()(Effect.fnUntraced(function*(file, get) {
  const before = get(uploadAtom)
  const resume = before._tag === "Paused" || before._tag === "Idle" && before.resume
  let progress: Progress = { phase: "preparing", transferred: 0, total: Math.max(1, file.size) }
  const report = (next: Progress) => {
    progress = next
    get.set(uploadAtom, Upload.Running({ progress }))
  }

  report(progress)

  const target = yield* options(get, ({ phase, transferred }) => {
    if (phase !== "complete") report({ phase, transferred, total: progress.total })
  })

  yield* sendFile(file, target).pipe(
    Effect.matchEffect({
      onSuccess: () => Effect.sync(() => get.set(uploadAtom, Upload.Sent())),
      onFailure: (error) =>
        Effect.map(pendingUpload(target), (saved) =>
          get.set(
            uploadAtom,
            Upload.Idle({
              notice: error.reason === "mismatch" ? "Select the original file to resume." : uploadFailure(error.code),
              discard: !!saved,
              resume,
              cleared: false
            })
          ))
    }),
    Effect.onInterrupt(() => Effect.sync(() => get.set(uploadAtom, Upload.Paused({ progress }))))
  )
}))

/**
 * Discard the unfinished upload. When the server no longer knows the session, only the saved checkpoint is removed.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const discardUploadAtom = shareRuntime.fn<void>()(Effect.fnUntraced(function*(_, get) {
  const target = yield* options(get)
  const id = yield* pendingUpload(target)
  const notice = yield* abortUpload(target).pipe(
    Effect.as("Upload discarded."),
    Effect.catchIf((error) => error.status === 401, (error) =>
      id
        ? forgetUpload(target, id).pipe(Effect.as("Saved upload removed from this browser."))
        : Effect.fail(error))
  )

  get.set(uploadAtom, Upload.Idle({ notice, discard: false, resume: false, cleared: true }))
}))
