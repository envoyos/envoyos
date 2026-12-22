/**
 * The confirmation an execution action shows before it writes.
 * @stability unstable
 * @since 0.0.1
 */
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { ReactNode } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import type { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import type { RecordAction } from "../../../lib/recordAction.ts"

/**
 * Confirm `action`, then submit `input` to the record's write. `done` runs with the write's value once it succeeds.
 * A failure keeps the dialog open with its message.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActionConfirm<I, A, E>({ action, title, write, input, done, cancel, disabled, children }: {
  action: Pick<RecordAction<never>, "label" | "danger">
  /** Defaults to the action's label as a question, such as "Retry run?". */
  title?: string
  write: ReturnType<typeof useWrite<I, A, E>>
  input: I
  done: (value: A) => void
  cancel: () => void
  disabled?: boolean
  children?: ReactNode
}) {
  const failed = AsyncResult.isFailure(write.result) && !write.pending

  return (
    <Confirm
      title={title ?? action.label + "?"}
      action={action.label}
      danger={action.danger}
      pending={write.pending}
      disabled={disabled ?? false}
      failure={failed
        ? failureMessage(write.result) ?? "Couldn’t complete this action. Check the current state before retrying."
        : undefined}
      onCancel={cancel}
      onConfirm={() =>
        void write.submit(input).then((exit) => {
          if (Exit.isSuccess(exit)) done(exit.value)
        })}
    >
      {children}
    </Confirm>
  )
}
