/**
 * The generated `web/src/features/notes/components/RemindButton.tsx`: send the owner a reminder about one note.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated `RemindButton.tsx` of the notes feature. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const remindButton = (system: boolean) => {
  const { external, local } = button(system, "../../../")

  return imports(
    [
      "import { useAtomValue } from \"@envoyos/react/Runtime\"",
      external,
      "import { Exit } from \"effect\"",
      "import { AsyncResult } from \"effect/reactivity\"",
      "import { useRef } from \"react\""
    ],
    [
      local,
      "import { useWrite } from \"../../../hooks/useWrite.ts\"",
      "import { remindersAtom, remindNote } from \"../atoms/notes.ts\""
    ]
  ) +
    `
// Reminders need the optional notifications.send grant. Without it the button stays hidden and notes still save.
export function RemindButton({ id }: { readonly id: string }) {
  const availability = useAtomValue(remindersAtom)
  const remind = useWrite(remindNote(id))
  // Retrying the same reminder reuses its operation, so the inbox shows it once.
  const operation = useRef(crypto.randomUUID())

  if (!AsyncResult.isSuccess(availability) || availability.value._tag !== "Available") return null

  const receipt = AsyncResult.isSuccess(remind.result) ? remind.result.value : undefined

  return (
    <>
      <Button
        variant="secondary"
        loading={remind.pending}
        onClick={() =>
          void remind.submit({ operation: operation.current }).then((exit) => {
            if (Exit.isSuccess(exit) && "id" in exit.value) operation.current = crypto.randomUUID()
          })}
      >
        Remind me
      </Button>
      {receipt && (
        <p role="status">{"id" in receipt ? "Saved to your inbox." : "Reminder unavailable. Your note is saved."}</p>
      )}
      {remind.failure && <p role="alert">{remind.failure}</p>}
    </>
  )
}
`
}
