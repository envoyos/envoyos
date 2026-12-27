/**
 * Mark every inbox message as read.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { markAllRead, unreadAtom } from "../atoms/inbox.ts"

/**
 * Shown only while a message is unread.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MarkAllRead() {
  const { notify } = useScreen()
  const unread = AsyncResult.getOrElse(useAtomValue(unreadAtom), () => 0)
  const write = useWrite(markAllRead)

  if (!unread) return null

  return (
    <Button
      size="sm"
      variant="ghost"
      loading={write.pending}
      onClick={() =>
        void write.submit().then((exit) =>
          notify(
            Exit.isSuccess(exit)
              ? "All messages marked as read"
              : "Couldn’t mark messages as read. Try again."
          )
        )}
    >
      Mark all as read
    </Button>
  )
}
