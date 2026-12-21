/**
 * A transfer owns its checkpoint slot until cancellation or completion.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { abortUpload, upload, type UploadOptions, type UploadProgress } from "@envoyos/client/Uploads"
import { httpRuntime } from "@envoyos/react/Runtime"
import { Effect, Semaphore } from "effect"
import { Atom } from "effect/reactivity"
import { useMemo } from "react"

type Transfer = {
  phase: UploadProgress["phase"] | "selecting" | "paused" | "canceled" | "failed"
  transferred: number
  verified: number
  id?: string
}

const initial: Transfer = { phase: "selecting", transferred: 0, verified: 0 }

function transferSlot() {
  const progress = Atom.make<Transfer>(initial)
  const lock = Semaphore.makeUnsafe(1)
  let file: File | null = null

  const command = httpRuntime.fn<{ action: "start" | "pause" | "cancel"; options: UploadOptions }>()(
    ({ action, options }, context) =>
      Effect.gen(function*() {
        const update = (value: Transfer) => context.set(progress, value)
        const failed = () => update({ ...context.registry.get(progress), phase: "failed" })

        if (action === "pause") {
          update({ ...context.registry.get(progress), phase: "paused" })
          return
        }

        if (action === "cancel") {
          return yield* abortUpload(options).pipe(Effect.match({
            onFailure: failed,
            onSuccess: () => {
              file = null
              update({ ...initial, phase: "canceled" })
            }
          }))
        }

        if (!file) return

        yield* upload(file, {
          ...options,
          onProgress: (value) => {
            update(value)
            options.onProgress?.(value)
          }
        }).pipe(Effect.match({
          onFailure: failed,
          onSuccess: ({ id }) => {
            file = null
            update({ ...context.registry.get(progress), phase: "complete", id })
          }
        }))
      }).pipe(lock.withPermits(1))
  ).pipe(Atom.setIdleTTL(0))

  return {
    progress,
    command,
    hasFile: () => file !== null,
    select(selected: File) {
      file = selected
    }
  }
}

/**
 * Mount once per slot. Resume reuses the original file and storage checkpoint.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useUpload(options: UploadOptions) {
  const transfer = useMemo(transferSlot, [options.base, options.slot])
  const progress = useAtomValue(transfer.progress)
  const submit = useAtomSet(transfer.command)

  function start(selected?: File) {
    if (selected) transfer.select(selected)
    if (!transfer.hasFile()) return

    submit({ action: "start", options })
  }

  return {
    progress,
    start,
    retry: () => start(),
    pause() {
      if (transfer.hasFile()) submit({ action: "pause", options })
    },
    cancel: () => submit({ action: "cancel", options })
  }
}
