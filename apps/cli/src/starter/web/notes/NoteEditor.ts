/**
 * The generated `web/src/features/notes/components/NoteEditor.tsx`: create or edit one note.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated `NoteEditor.tsx` of the notes feature. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const noteEditor = (system: boolean) => {
  const { external, local } = button(system, "../../../")

  return imports(
    [
      "import { useForm } from \"@tanstack/react-form\"",
      external,
      "import { Exit, Schema } from \"effect\"",
      "import { useRef } from \"react\""
    ],
    [
      "import type { Note } from \"../../../../../shared/Api.ts\"",
      local,
      "import { TextField } from \"../../../components/TextField.tsx\"",
      "import { useWrite } from \"../../../hooks/useWrite.ts\"",
      "import { createNote, updateNote } from \"../atoms/notes.ts\"",
      "import { type Attempt, emptyNote, nextAttempt, NoteForm } from \"../model/noteForm.ts\""
    ]
  ) +
    `
// A new note clears the editor after it saves. An edit hands control back through onDone.
export function NoteEditor({ note, onDone }: { readonly note?: typeof Note.Type; readonly onDone?: () => void }) {
  const save = useWrite(note ? updateNote(note.id) : createNote)
  const attempt = useRef<Attempt | undefined>(undefined)
  const form = useForm({
    defaultValues: note ? { title: note.title, content: note.content } : emptyNote,
    validators: { onChange: Schema.toStandardSchemaV1(NoteForm) },
    onSubmit: ({ value, formApi }) => {
      const current = nextAttempt(attempt.current, value, () => crypto.randomUUID())
      attempt.current = current

      return save.submit({ ...value, operation: current.operation }).then((exit) => {
        if (Exit.isFailure(exit)) return

        attempt.current = undefined
        if (onDone) onDone()
        else formApi.reset()
      })
    }
  })

  return (
    <form
      aria-label={note ? "Edit note" : "New note"}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="title">{(field) => <TextField label="Title" field={field} />}</form.Field>
      <form.Field name="content">{(field) => <TextField label="Note" field={field} multiline />}</form.Field>
      {save.failure && <p role="alert">{save.failure}</p>}
      <div className="flex gap-2">
        <Button type="submit" loading={save.pending}>{note ? "Save changes" : "Save note"}</Button>
        {onDone && <Button variant="ghost" disabled={save.pending} onClick={onDone}>Cancel</Button>}
      </div>
    </form>
  )
}
`
}
