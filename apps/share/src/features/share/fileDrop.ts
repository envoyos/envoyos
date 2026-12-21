/**
 * Resumable file uploads for a redeemed drop link.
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
import * as Effect from "effect/Effect"
import type * as HttpClient from "effect/http/HttpClient"

import { uploadFailure } from "./presentation.ts"

/**
 * Bind progress and cancellation to the session granted by this link.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function bindFileDrop(
  session: string,
  dropId: string,
  message: HTMLElement,
  submit: (pending: string, request: Effect.Effect<void, unknown, HttpClient.HttpClient>) => void
) {
  const form = document.querySelector<HTMLFormElement>("#drop")!
  const source = document.querySelector<HTMLInputElement>("#source")!
  const discard = document.querySelector<HTMLButtonElement>("#discard")!
  const transfer = document.querySelector<HTMLProgressElement>("#transfer")!
  const pause = document.querySelector<HTMLButtonElement>("#pause")!
  const label = document.querySelector<HTMLElement>("#send-label")!
  const options: UploadOptions = {
    base: location.origin + "/storage",
    authorization: { share: session },
    slot: dropId,
    onProgress: ({ phase, transferred }) => {
      transfer.hidden = false
      transfer.value = transferred

      pause.hidden = phase !== "uploading"
      message.textContent = phase === "hashing"
        ? "Checking file…"
        : phase === "uploading"
        ? "Uploading " + Math.floor(transfer.position * 100) + "%"
        : "Verifying file…"
    }
  }

  form.hidden = false
  discard.addEventListener("click", () =>
    submit(
      "Discarding upload…",
      Effect.gen(function*() {
        const id = yield* pendingUpload(options)
        const result = yield* abortUpload(options).pipe(
          Effect.as("Upload discarded."),
          Effect.catchIf((error) => error.status === 401, (error) =>
            id
              ? forgetUpload(options, id).pipe(Effect.as("Saved upload removed from this browser."))
              : Effect.fail(error))
        )
        discard.hidden = true
        form.reset()
        label.textContent = "Send file"
        transfer.hidden = true
        message.textContent = result
      })
    ))

  source.onchange = () => {
    label.textContent = "Send file"
    transfer.hidden = true
    message.textContent = ""
  }

  form.onsubmit = (event) => {
    event.preventDefault()
    const selected = source.files?.[0]
    if (!selected) return

    transfer.max = Math.max(1, selected.size)

    const paused = Effect.callback<"paused">((resume, signal) => {
      pause.addEventListener("click", () => resume(Effect.succeed("paused")), { once: true, signal })
    })

    submit(
      "Preparing upload…",
      Effect.raceFirst(sendFile(selected, options), paused).pipe(
        Effect.ensuring(Effect.sync(() => {
          pause.hidden = true
        })),
        Effect.tapError(() =>
          pendingUpload(options).pipe(Effect.map((id) => {
            discard.hidden = !id
          }))
        ),
        Effect.match({
          onSuccess: (result) => {
            if (result === "paused") {
              discard.hidden = false
              label.textContent = "Resume upload"
              message.textContent = "Upload paused. Resume with the same file or discard it."
              return
            }
            label.textContent = "Send file"
            transfer.hidden = true
            discard.hidden = true
            form.reset()
            message.textContent = "File sent."
          },
          onFailure: (error) => {
            transfer.hidden = true
            message.textContent = error.reason === "mismatch"
              ? "Select the original file to resume."
              : uploadFailure(error.code)
          }
        })
      )
    )
  }
}
