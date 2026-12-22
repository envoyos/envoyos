/**
 * The generated `web/src/features/sharing/components/ShareEditor.tsx`: create a link to one note.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated `ShareEditor.tsx` of the sharing feature. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const shareEditor = (system: boolean) => {
  const { external, local } = button(system, "../../../")

  return imports(
    [
      "import { useForm } from \"@tanstack/react-form\"",
      external,
      system && "import { Input } from \"@envoyos/ui/input\"",
      "import { Exit, Schema } from \"effect\"",
      "import { AsyncResult } from \"effect/reactivity\""
    ],
    [
      local,
      "import { CheckboxField } from \"../../../components/CheckboxField.tsx\"",
      "import { TextField } from \"../../../components/TextField.tsx\"",
      "import { useWrite } from \"../../../hooks/useWrite.ts\"",
      "import { publishShare } from \"../atoms/sharing.ts\"",
      "import { emptyShare, ShareForm, shareGrant, sharingFailures } from \"../model/shareForm.ts\""
    ]
  ) +
    `
export function ShareEditor({ note, revision }: { readonly note: string; readonly revision: string }) {
  const publish = useWrite(publishShare(note), sharingFailures)
  const form = useForm({
    defaultValues: emptyShare,
    validators: { onChange: Schema.toStandardSchemaV1(ShareForm) },
    onSubmit: ({ value, formApi }) =>
      publish.submit({ revision, options: shareGrant(value, Date.now()) }).then((exit) => {
        if (Exit.isSuccess(exit)) formApi.reset()
      })
  })
  const link = AsyncResult.isSuccess(publish.result) ? publish.result.value : undefined

  return (
    <div className="flex flex-col gap-3">
      {link && (
        <div role="status" className="flex flex-col gap-2">
          <p>Copy this link now. It is shown once. Send any passphrase separately.</p>
          ${system ? "<Input" : "<input"}
            readOnly
            value={link.url}
            aria-label="Recipient link"
            onFocus={(event) => event.currentTarget.select()}${
              system ? "" : "\n            className=\"rounded-md border px-3 py-2\""
            }
          />
          <Button variant="ghost" onClick={publish.reset}>Hide link</Button>
        </div>
      )}
      <form
        aria-label="Create a link"
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="named">{(field) => <CheckboxField label="Only a named guest" field={field} />}</form.Field>
        <form.Subscribe selector={(state) => state.values.named}>
          {(named) =>
            named
              ? (
                <form.Field name="guest">
                  {(field) => <TextField label="Guest ID from Console" field={field} />}
                </form.Field>
              )
              : (
                <form.Field name="passphrase">
                  {(field) => (
                    <TextField
                      label="Passphrase (optional)"
                      field={field}
                      type="password"
                      autoComplete="new-password"
                    />
                  )}
                </form.Field>
              )}
        </form.Subscribe>
        <form.Field name="days">
          {(field) => <TextField label="Days until the link ends" field={field} type="number" />}
        </form.Field>
        <form.Field name="limit">
          {(field) => <TextField label="Most opens (optional)" field={field} type="number" />}
        </form.Field>
        <form.Field name="read">{(field) => <CheckboxField label="Read" field={field} />}</form.Field>
        <form.Field name="download">{(field) => <CheckboxField label="Download the text" field={field} />}</form.Field>
        <form.Subscribe selector={(state) => state.values.read}>
          {(read) =>
            read
              ? <form.Field name="comment">{(field) => <CheckboxField label="Comment" field={field} />}</form.Field>
              : <p className="text-sm">A download gives recipients the title and the text.</p>}
        </form.Subscribe>
        <form.Field name="live">{(field) => <CheckboxField label="Include later edits" field={field} />}</form.Field>
        {publish.failure && <p role="alert">{publish.failure}</p>}
        <Button type="submit" loading={publish.pending}>Create link</Button>
        <p className="text-sm">Revoking a link stops new requests. Recipients keep any copies they saved.</p>
      </form>
    </div>
  )
}
`
}
