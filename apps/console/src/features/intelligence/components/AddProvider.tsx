/**
 * Add an AI provider: pick its logo and paste a key.
 * @stability unstable
 * @since 0.0.1
 */
import { Provider } from "@envoyos/protocol/ai/Profiles"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { DialogBody, DialogClose, DialogFooter } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { PlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { RadioCard, RadioGroup } from "@envoyos/ui/radio-group"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { useMemo, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { addConnection } from "../atoms/providers.ts"
import { addProviderForm } from "../model/providerForm.ts"
import { KeyField, ProviderDialog } from "./ProviderDialog.tsx"

// Ollama runs on the owner's server and takes no key.
const providers = Provider.literals.filter((id) => id !== "ollama")

/**
 * The button that adds a provider. `taken` lists the names of the ones there are.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AddProvider({ taken }: { taken: ReadonlyArray<string> }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <PlusIcon size={14} />Add provider
      </Button>
      {open && <AddProviderDialog taken={taken} close={() => setOpen(false)} />}
    </>
  )
}

function AddProviderDialog({ taken, close }: { taken: ReadonlyArray<string>; close: () => void }) {
  const { notify } = useScreen()
  const add = useWrite(addConnection)
  const schema = useMemo(() => addProviderForm(taken), [taken])
  const form = useForm({
    defaultValues: { provider: "anthropic", name: "", key: "" },
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      const connection = Schema.decodeSync(schema)(value)

      return add.submit(connection).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify(connection.name + " added")
        close()
      })
    }
  })

  return (
    <ProviderDialog title="Add a provider" wide pending={add.pending} close={close}>
      <form
        noValidate
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <DialogBody className="grid grid-cols-1 gap-4">
          <form.Field name="provider">
            {(field) => (
              <RadioGroup
                aria-label="Provider"
                className="grid gap-2 sm:grid-cols-2"
                value={field.state.value}
                onValueChange={(value) => field.handleChange(String(value))}
              >
                {providers.map((id) => (
                  <RadioCard
                    key={id}
                    value={id}
                    className="px-3 py-2.5 text-[13px]"
                    icon={<ProviderMark provider={id} />}
                    title={providerLabel("model", id)}
                  />
                ))}
              </RadioGroup>
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.values.provider}>
            {(provider) => (
              <form.Field name="key">
                {(field) => <KeyField label="API key" provider={provider} field={field} />}
              </form.Field>
            )}
          </form.Subscribe>
          <Disclosure label="More options">
            <form.Field name="name">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel>Name</FieldLabel>
                  <Input
                    maxLength={80}
                    placeholder="Helps when you add two keys of one provider"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                  />
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
          </Disclosure>
          {add.message() && (
            <p role="alert">
              {add.message({ Conflict: "Another provider has this name. Choose a different one." })}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose size="md">Cancel</DialogClose>
          <Button type="submit" loading={add.pending} disabled={add.pending}>Add provider</Button>
        </DialogFooter>
      </form>
    </ProviderDialog>
  )
}
