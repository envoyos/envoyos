/**
 * Mark an opened message read.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useRef } from "react"

import { useWrite } from "../../../hooks/useWrite.ts"
import { markRead } from "../atoms/inbox.ts"

/**
 * Submit once, when the message opens, never while its list preloads. A failure offers a retry.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ReadReceipt({ id }: { id: string }) {
  const { result, pending, submit } = useWrite(markRead(id))
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    if (!pending) void submit()
  }, [submit, pending])

  if (!AsyncResult.isFailure(result) || pending) return null
  return (
    <div role="alert" className="my-3 flex items-center gap-2 text-xs text-danger">
      Couldn’t mark this notification as read.
      <Button size="sm" variant="secondary" onClick={() => void submit()}>Try again</Button>
    </div>
  )
}
