/**
 * Mark every unread message read, after a confirmation.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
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
  const [confirming, confirm] = useState(false)

  if (!unread && !confirming) return null

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          write.reset()
          confirm(true)
        }}
      >
        Mark all as read
      </Button>
      {confirming && (
        <Confirm
          title="Mark all as read?"
          action="Mark all as read"
          danger={false}
          pending={write.pending}
          failure={AsyncResult.isFailure(write.result) && !write.pending
            ? failureMessage(write.result) ?? "Couldn’t mark messages as read. Try again."
            : undefined}
          onCancel={() => confirm(false)}
          onConfirm={() =>
            void write.submit().then((exit) => {
              if (!Exit.isSuccess(exit)) return
              confirm(false)
              notify("All messages marked as read")
            })}
        >
          <p>This marks all unread messages in your inbox as read.</p>
        </Confirm>
      )}
    </>
  )
}
