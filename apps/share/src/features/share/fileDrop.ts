/**
 * Resumable file uploads for a redeemed drop link.
 * @stability unstable
 * @since 0.0.1
 */
import { abortUpload, upload as sendFile, type UploadOptions } from "@envoyos/client/Uploads"
import * as Effect from "effect/Effect"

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
  submit: (request: Effect.Effect<void, unknown>) => void
) {
  const form = document.querySelector<HTMLFormElement>("#drop")!
  const source = document.querySelector<HTMLInputElement>("#source")!
  const discard = document.querySelector<HTMLButtonElement>("#discard")!
  const transfer = document.querySelector<HTMLProgressElement>("#transfer")!
  const options: UploadOptions = {
    base: location.origin + "/storage",
    authorization: { share: session },
    slot: dropId,
    onProgress: ({ phase, transferred, verified }) => {
      transfer.hidden = false
      transfer.value = transferred

      message.textContent = phase === "hashing"
        ? "Checking file…"
        : transferred + " bytes sent, " + verified + " verified."
    }
  }

  form.hidden = false
  discard.onclick = () =>
    submit(
      abortUpload(options).pipe(Effect.map(() => {
        discard.hidden = true
        source.value = ""
        message.textContent = "Upload discarded."
      }))
    )

  form.onsubmit = (event) => {
    event.preventDefault()
    const selected = source.files?.[0]
    if (!selected) return

    transfer.max = Math.max(1, selected.size)

    submit(
      sendFile(selected, options).pipe(Effect.match({
        onSuccess: () => {
          transfer.hidden = true
          discard.hidden = true
          source.value = ""
          message.textContent = "File sent."
        },
        onFailure: (error) => {
          transfer.hidden = true
          discard.hidden = false
          message.textContent = error.reason === "mismatch"
            ? "Select the original file to resume."
            : "Upload failed. Check your link and file, then try again."
        }
      }))
    )
  }
}
