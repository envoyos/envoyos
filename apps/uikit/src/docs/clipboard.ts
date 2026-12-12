/**
 * Clipboard feedback for interactive catalog examples.
 * @stability unstable
 * @since 0.0.1
 */
import { useHaptics } from "@envoyos/ui/haptics"
import { toast } from "@envoyos/ui/toast"
import { Effect } from "effect"
import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Only announce success once the browser grants clipboard access.
 * @category interaction
 * @stability unstable
 * @since 0.0.1
 */
export function copyText(value: string, onCopied?: () => void) {
  return Effect.tryPromise(() => navigator.clipboard.writeText(value)).pipe(
    Effect.match({
      onFailure: () => {
        toast.error("Couldn’t copy", { description: "Allow clipboard access and try again." })
      },
      onSuccess: () => onCopied?.()
    }),
    Effect.runPromise
  )
}

/**
 * Keep feedback associated with the value that was copied, even when the sample changes.
 * @category interaction
 * @stability unstable
 * @since 0.0.1
 */
export function useCopy(value: string) {
  const [last, setLast] = useState<string>()
  const reset = useRef(0)
  const haptic = useHaptics()

  useEffect(() => () => window.clearTimeout(reset.current), [])

  const copy = useCallback(() => copyText(value, () => {
    haptic("selection")
    setLast(value)
    window.clearTimeout(reset.current)
    reset.current = window.setTimeout(() => setLast(undefined), 1400)
  }), [value, haptic])

  return { copy, copied: last === value }
}
