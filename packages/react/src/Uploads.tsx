/**
 * A transfer owns its checkpoint slot until cancellation or completion.
 * @stability unstable
 * @since 0.0.1
 */
import { abortUpload, upload, type UploadOptions, type UploadProgress } from "@envoyos/client/Uploads"
import { Effect, Fiber } from "effect"
import { useEffect, useRef, useState } from "react"

type Transfer = {
  phase: UploadProgress["phase"] | "selecting" | "paused" | "canceled" | "failed"
  transferred: number
  verified: number
  id?: string
}

const initial: Transfer = { phase: "selecting", transferred: 0, verified: 0 }

/**
 * Mount once per slot. Resume reuses the original file and storage checkpoint.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useUpload(options: UploadOptions) {
  const [progress, set] = useState<Transfer>(initial)
  const file = useRef<File | null>(null)
  const task = useRef<Fiber.Fiber<void> | null>(null)
  const generation = useRef(0)

  function replace(effect: Effect.Effect<void>) {
    const previous = task.current

    task.current = Effect.runFork(previous ? Fiber.interrupt(previous).pipe(Effect.andThen(effect)) : effect)
  }

  function start(selected = file.current) {
    if (!selected) return

    file.current = selected
    const current = ++generation.current

    replace(
      upload(selected, {
        ...options,
        onProgress: (value) => {
          if (current !== generation.current) return

          set(value)
          options.onProgress?.(value)
        }
      }).pipe(Effect.match({
        onFailure: () => {
          if (current === generation.current) set((value) => ({ ...value, phase: "failed" }))
        },
        onSuccess: ({ id }) => {
          if (current !== generation.current) return

          file.current = null
          set((value) => ({ ...value, phase: "complete", id }))
        }
      }))
    )
  }

  useEffect(() => () => {
    generation.current++
    if (task.current) Effect.runFork(Fiber.interrupt(task.current))
  }, [])

  return {
    progress,
    start,
    retry: () => start(),
    pause() {
      if (!file.current) return

      generation.current++
      replace(Effect.void)
      set((value) => ({ ...value, phase: "paused" }))
    },
    cancel() {
      const current = ++generation.current

      replace(
        abortUpload(options).pipe(Effect.match({
          onFailure: () => {
            if (current === generation.current) set((value) => ({ ...value, phase: "failed" }))
          },
          onSuccess: () => {
            if (current !== generation.current) return

            file.current = null
            set({ ...initial, phase: "canceled" })
          }
        }))
      )
    }
  }
}
