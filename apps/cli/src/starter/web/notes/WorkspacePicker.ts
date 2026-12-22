/**
 * The generated `web/src/features/notes/components/WorkspacePicker.tsx`: open or create a shared list.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated `WorkspacePicker.tsx` of the notes feature. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const workspacePicker = (system: boolean) => {
  const { external, local } = button(system, "../../../")

  return imports(
    ["import { useForm } from \"@tanstack/react-form\"", external, "import { Schema } from \"effect\""],
    [
      local,
      "import { TextField } from \"../../../components/TextField.tsx\"",
      "import { WorkspaceForm } from \"../model/workspaceForm.ts\""
    ]
  ) +
    `
export function WorkspacePicker({ current }: { readonly current: string }) {
  const form = useForm({
    defaultValues: { name: current === "_private" ? "" : current },
    validators: { onChange: Schema.toStandardSchemaV1(WorkspaceForm) },
    // Each list has its own data and cache, so opening one loads the page again.
    onSubmit: ({ value }) => location.assign("/?workspace=" + encodeURIComponent(value.name))
  })

  return (
    <form
      aria-label="Open a shared list"
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="name">{(field) => <TextField label="Shared list name" field={field} />}</form.Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="secondary">Open or create list</Button>
        {current !== "_private" && <a href="/" className="text-sm underline">Back to private notes</a>}
      </div>
    </form>
  )
}
`
}
