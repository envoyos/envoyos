/**
 * The shared confirmation for page actions that still run through the funnel. Removed in 12.15, once every feature
 * binds its own write to `Confirm`.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation } from "@envoyos/react/Requests"
import { useForm } from "@tanstack/react-form"
import { useEffect, useState } from "react"

import { useScreen } from "../hooks/useScreen.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { failureMessage, failureTag } from "../lib/failureMessage.ts"
import { type Change, labels } from "../lib/recordActions.ts"
import { recordName, title } from "../lib/records.ts"
import { Confirm } from "./Confirm.tsx"

/**
 * Preserve the operation key when retrying an interrupted submission.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function LegacyConfirm(
  { operator, change, cancel, complete }: {
    operator: ReturnType<typeof bind>
    change: Change
    cancel: () => void
    complete: (receipt: unknown) => void
  }
) {
  const [started, setStarted] = useState(false)
  const { action, row } = change
  const { view } = useScreen()
  const { result, submit } = useMutation(operator.command(action))

  const form = useForm({
    defaultValues: { value: "" },
    onSubmit: ({ value: { value } }) => {
      if (result.waiting) return

      setStarted(true)
      submit({ row, key: change.key, value })
    }
  })

  const danger = [
    "removeBudget",
    "revokeClient",
    "stop",
    "close"
  ].includes(action)

  useEffect(() => {
    if (!started || result.waiting || result._tag !== "Success") return

    complete(result.value)
  }, [started, result, complete])

  const reason = failureTag(result)
  return (
    <Confirm
      title={labels[action] + "?"}
      action={labels[action]}
      danger={danger}
      pending={result.waiting}
      failure={started && result._tag === "Failure" && !result.waiting
        ? reason === "Conflict"
          ? "This record changed. Refresh before trying again."
          : reason === "Unauthorized"
          ? "Sign in again to confirm access."
          : failureMessage(result) ?? "Couldn’t complete this action. Check the current state before retrying."
        : undefined}
      onCancel={cancel}
      onConfirm={() => void form.handleSubmit()}
    >
      <p>
        {recordName(view.page, row)}{" "}
        {row.id != null && String(row.id) !== title(row) && (
          <small className="ml-2 text-fg-muted">{String(row.id)}</small>
        )}
      </p>
      {action === "removeBudget" && (
        <p>Removing this {String(row.period)} limit allows spending up to any other applicable limits.</p>
      )}
    </Confirm>
  )
}
