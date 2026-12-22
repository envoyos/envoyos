/**
 * Mounts the live subscription and shows when it is reconnecting.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomMount, useAtomValue } from "@envoyos/react/Runtime"

import { liveAtom, liveStatusAtom } from "../atoms/live.ts"

/**
 * Keep the live subscription for `principal` open and say so while it reconnects.
 * @internal
 */
export function LiveUpdates({ principal }: { principal: string }) {
  useAtomMount(liveAtom(principal))
  const status = useAtomValue(liveStatusAtom)

  if (status !== "disconnected") return null

  return (
    <div
      className="popup-surface pointer-events-none fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-lg px-3 py-2 text-xs text-fg-muted"
      role="status"
    >
      Reconnecting…
    </div>
  )
}
