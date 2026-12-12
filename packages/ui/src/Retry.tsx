/**
 * Confirm a single workflow attempt against its full identifier.
 * @stability unstable
 * @since 0.0.1
 */
import { useForm } from "@tanstack/react-form"
import { useRef } from "react"

import { Button, Input } from "./Controls.tsx"

/**
 * The caller owns authorization and execution.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Retry({ id, onRetry }: { id: string; onRetry: (reason: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useForm({
    defaultValues: { reason: "" },
    onSubmit: ({ value }) => {
      onRetry(value.reason.trim())
      dialog.current?.close()
    }
  })

  return (
    <>
      <Button variant="primary" onClick={() => dialog.current?.showModal()}>Retry</Button>
      <dialog ref={dialog} aria-labelledby="retry-title" onClose={() => form.reset()}>
        <h2 id="retry-title">Retry this run?</h2>
        <code>{id}</code>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <form.Field name="reason">
            {(field) => (
              <label>
                Reason<Input
                  required
                  pattern=".*\S.*"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
              </label>
            )}
          </form.Field>
          <Button onClick={() => dialog.current?.close()}>Cancel</Button>{" "}
          <Button type="submit" variant="primary">Retry run</Button>
        </form>
      </dialog>
    </>
  )
}
