/**
 * Test a provider's key, replace it, or turn the provider off and on.
 * @stability unstable
 * @since 0.0.1
 */
import type { Connection } from "@envoyos/protocol/ai/Connections"
import { Button } from "@envoyos/ui/button"
import { DialogBody, DialogClose, DialogFooter } from "@envoyos/ui/dialog"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureDetail } from "../../../lib/failureMessage.ts"
import { testConnection, updateConnection } from "../atoms/providers.ts"
import { rotateProviderForm } from "../model/providerForm.ts"
import { KeyField, ProviderDialog } from "./ProviderDialog.tsx"

type Connection = typeof Connection.Type

type Action = "rotate" | "test" | "enable" | "disable"

const titles = {
  rotate: "Rotate key",
  test: "Test key",
  enable: "Turn on",
  disable: "Turn off"
} satisfies Record<Action, string>

/**
 * The row menu for one provider.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderActions({ connection }: { connection: Connection }) {
  const [action, setAction] = useState<Action>()

  const close = () => setAction(undefined)

  return (
    <>
      <RowMenu label={connection.name}>
        {connection.enabled && <DropdownMenuItem onSelect={() => setAction("test")}>{titles.test}</DropdownMenuItem>}
        {connection.enabled && (
          <DropdownMenuItem onSelect={() => setAction("rotate")}>{titles.rotate}</DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => setAction(connection.enabled ? "disable" : "enable")}>
          {connection.enabled ? titles.disable : titles.enable}
        </DropdownMenuItem>
      </RowMenu>
      {action === "rotate" && <RotateDialog connection={connection} close={close} />}
      {action === "test" && <TestDialog connection={connection} close={close} />}
      {(action === "enable" || action === "disable") && (
        <ToggleDialog connection={connection} enabled={action === "enable"} close={close} />
      )}
    </>
  )
}

function RotateDialog({ connection, close }: { connection: Connection; close: () => void }) {
  const { notify } = useScreen()
  const update = useWrite(updateConnection(connection.id))
  const form = useForm({
    defaultValues: { provider: String(connection.provider), key: "" },
    validators: { onChange: Schema.toStandardSchemaV1(rotateProviderForm) },
    onSubmit: ({ value }) =>
      update.submit(Schema.decodeSync(rotateProviderForm)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Key saved")
        close()
      })
  })

  return (
    <ProviderDialog
      title={"Rotate the " + connection.name + " key"}
      provider={connection.provider}
      pending={update.pending}
      close={close}
    >
      <form
        noValidate
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <DialogBody className="grid grid-cols-1 gap-4">
          <form.Field name="key">
            {(field) => <KeyField label="New API key" field={field} provider={connection.provider} />}
          </form.Field>
          {update.message() && <p role="alert">{update.message()}</p>}
        </DialogBody>
        <DialogFooter>
          <DialogClose size="md">Cancel</DialogClose>
          <Button type="submit" loading={update.pending} disabled={update.pending}>{titles.rotate}</Button>
        </DialogFooter>
      </form>
    </ProviderDialog>
  )
}

function ToggleDialog({ connection, enabled, close }: { connection: Connection; enabled: boolean; close: () => void }) {
  const { notify } = useScreen()
  const update = useWrite(updateConnection(connection.id))

  return (
    <ProviderDialog
      title={titles[enabled ? "enable" : "disable"] + " " + connection.name + "?"}
      provider={connection.provider}
      pending={update.pending}
      close={close}
    >
      <DialogBody className="grid gap-4">
        <p>
          {enabled
            ? "Apps can use its models again."
            : "Its models stop working until you turn it on again. The key is kept."}
        </p>
        {update.message() && <p role="alert">{update.message()}</p>}
      </DialogBody>
      <DialogFooter>
        <DialogClose size="md">Cancel</DialogClose>
        <Button
          loading={update.pending}
          disabled={update.pending}
          onClick={() =>
            void update.submit({ provider: connection.provider, enabled }).then((exit) => {
              if (Exit.isFailure(exit)) return

              notify(connection.name + (enabled ? " is on" : " is off"))
              close()
            })}
        >
          {enabled ? titles.enable : titles.disable}
        </Button>
      </DialogFooter>
    </ProviderDialog>
  )
}

function TestDialog({ connection, close }: { connection: Connection; close: () => void }) {
  const test = useWrite(testConnection(connection.id))

  const models = test.result._tag === "Success" ? test.result.value : undefined
  const detail = failureDetail(test.result)

  return (
    <ProviderDialog
      title={"Test the " + connection.name + " key"}
      provider={connection.provider}
      pending={test.pending}
      close={close}
    >
      <DialogBody>
        {models ?
          (
            <>
              <p role="status">
                The key works. It can use {models.length} {models.length === 1 ? "model" : "models"}.
              </p>
              <ul className="mt-3 max-h-60 empty:hidden overflow-auto overscroll-contain divide-y divide-hairline rounded-lg border border-hairline break-all font-mono text-xs text-fg-muted [&_li]:px-3 [&_li]:py-2">
                {models.map((model) => <li key={model}>{model}</li>)}
              </ul>
            </>
          ) :
          <p>This asks for the list of models. It sends no prompt and costs nothing.</p>}
        {test.message() !== undefined
          ? (
            <p role="alert" className="mt-3">
              {test.message({ fallback: "Couldn’t list models. Check that the key is still valid." })}
              {detail && (
                <span className="mt-1 block break-words text-xs text-fg-muted">The provider said: {detail}</span>
              )}
            </p>
          )
          : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose size="md">Close</DialogClose>
        {!models && (
          <Button
            loading={test.pending}
            disabled={test.pending}
            onClick={() => void test.submit(connection.provider)}
          >
            {titles.test}
          </Button>
        )}
      </DialogFooter>
    </ProviderDialog>
  )
}
