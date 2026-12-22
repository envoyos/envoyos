/**
 * Resumable upload controls for the `?uploads` fixture view.
 * @stability unstable
 * @since 0.0.1
 */
import { abortUpload, upload, UploadError, type UploadOptions } from "@envoyos/client/Uploads"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FiberSet from "effect/FiberSet"
import type * as HttpClient from "effect/http/HttpClient"

/**
 * Mount the resumable upload controls. Requires an `HttpClient` from the page's runtime.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const mountUploads = Effect.fnUntraced(function*(
  base: URL,
  session: Effect.Effect<{ readonly csrf: string; readonly actor: { readonly id: string } }, unknown>
) {
  const run = yield* FiberSet.makeRuntime<HttpClient.HttpClient, void, never>()
  const file = document.createElement("input")
  file.type = "file"
  file.setAttribute("aria-label", "Source file")

  const start = document.createElement("button")
  const pause = document.createElement("button")
  const abort = document.createElement("button")
  const status = document.createElement("output")
  status.id = "transfer"

  start.textContent = "Start or resume"
  pause.textContent = "Pause"
  abort.textContent = "Abort"
  pause.disabled = true
  document.body.append(file, start, pause, abort, status)

  const settings = session.pipe(
    Effect.map(({ actor, csrf }): UploadOptions => ({
      base: base.href + "/storage",
      authorization: { csrf },
      slot: actor.id,
      concurrency: 1,
      onProgress: ({ phase, transferred, verified }) => {
        status.textContent = [phase, transferred, verified].join(" ")
      }
    }))
  )

  let active: Fiber.Fiber<void> | undefined

  start.onclick = () => {
    const source = file.files?.[0]
    if (!source || active) return

    start.disabled = true
    pause.disabled = false
    active = run(settings.pipe(
      Effect.flatMap((options) => upload(source, options)),
      Effect.match({
        onFailure: (error) => {
          status.textContent = error instanceof UploadError ? error.reason : "Upload failed"
        },
        onSuccess: ({ id }) => {
          status.dataset.object = id
        }
      }),
      Effect.ensuring(Effect.sync(() => {
        active = undefined
        start.disabled = false
        pause.disabled = true
      }))
    ))
  }

  pause.onclick = () => {
    if (active) {
      run(
        Fiber.interrupt(active).pipe(Effect.map(() => {
          status.textContent = "Paused"
        }))
      )
    }
  }

  abort.onclick = () => {
    abort.disabled = true
    run(
      Effect.gen(function*() {
        if (active) yield* Fiber.interrupt(active)
        start.disabled = true
        yield* settings.pipe(Effect.flatMap(abortUpload))
        status.textContent = "Aborted"
      }).pipe(
        Effect.catch(() => Effect.sync(() => {
          status.textContent = "Abort failed"
        })),
        Effect.ensuring(Effect.sync(() => {
          abort.disabled = false
          start.disabled = false
        }))
      )
    )
  }
})
