/**
 * Test, reconnect or disconnect one account.
 * @stability unstable
 * @since 0.0.1
 */
import { CommaList } from "@envoyos/protocol/CommaList"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import type { Atom } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { disconnectAccount, oauthConsent, testAccount } from "../atoms/accounts.ts"
import { type Account, accountHealth } from "../model/account.ts"
import { accountActions } from "../model/accountActions.ts"

const ReconnectForm = Schema.Struct({
  operations: CommaList.check(
    Schema.makeFilter((names) =>
      names.length > 0 && names.every((name) => /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}$/.test(name)) ||
      "Enter operation names separated by commas."
    )
  )
})

type Action = keyof typeof accountActions

const order = ["test", "reconnect", "disconnect"] as const satisfies ReadonlyArray<Action>

function Simple<E>({ account, action, write: atom, close }: {
  account: Account
  action: "test" | "disconnect"
  write: Atom.AtomResultFn<void, void, E>
  close: () => void
}) {
  const { notify } = useScreen()
  const write = useWrite(atom)

  const { label, receipt, danger } = accountActions[action]

  return (
    <Confirm
      title={label + "?"}
      action={label}
      danger={danger}
      pending={write.pending}
      failure={write.failure && (failureMessage(write.result) ?? "Couldn’t update this account. Try again.")}
      onCancel={close}
      onConfirm={() =>
        void write.submit().then((exit) => {
          if (Exit.isFailure(exit)) return

          notify(receipt)
          close()
        })}
    >
      <p>{account.label}</p>
      {action === "disconnect" && (
        <p>Apps using this account will lose access. Check the app list before continuing.</p>
      )}
    </Confirm>
  )
}

function Reconnect({ account, close }: { account: Account; close: () => void }) {
  const { notify } = useScreen()
  const consent = useWrite(oauthConsent)
  const form = useForm({
    defaultValues: { operations: "" },
    validators: { onChange: Schema.toStandardSchemaV1(ReconnectForm) },
    onSubmit: ({ value }) => {
      const { operations } = Schema.decodeSync(ReconnectForm)(value)

      return consent.submit({ label: account.label, reconnect: account.id, operations }).then((exit) => {
        if (Exit.isFailure(exit)) return
        if (exit.value) return location.assign(exit.value)

        notify(accountActions.reconnect.receipt)
        close()
      })
    }
  })

  return (
    <Confirm
      title={accountActions.reconnect.label + "?"}
      action={accountActions.reconnect.label}
      danger={false}
      pending={consent.pending}
      failure={consent.failure && (failureMessage(consent.result) ?? "Couldn’t start Google sign-in. Try again.")}
      onCancel={close}
      onConfirm={() => void form.handleSubmit()}
    >
      <p>{account.label}</p>
      <p>Enter operation names separated by commas. Review the permissions in Google.</p>
      <form.Field name="operations">
        {(field) => (
          <Field invalid={!!fieldError(field.state.meta)}>
            <FieldLabel>Google operations</FieldLabel>
            <Input
              value={field.state.value}
              readOnly={consent.pending}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
            {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
          </Field>
        )}
      </form.Field>
    </Confirm>
  )
}

/**
 * The account's available actions as buttons, each opening its confirmation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountActions({ account }: { account: Account }) {
  const [open, setOpen] = useState<Action>()

  const close = () => setOpen(undefined)
  const available = order.filter((action) => accountActions[action].available(account))

  if (!available.length) return null

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {available.map((action) => (
        <Button
          key={action}
          size="sm"
          variant={action === "disconnect"
            ? "danger-soft"
            : action === "reconnect" && accountHealth(account) === "Needs reconnecting"
            ? "primary"
            : "secondary"}
          onClick={() => setOpen(action)}
        >
          {accountActions[action].label}
        </Button>
      ))}
      {open === "reconnect" && <Reconnect account={account} close={close} />}
      {open === "test" && <Simple account={account} action="test" write={testAccount(account.id)} close={close} />}
      {open === "disconnect" && (
        <Simple account={account} action="disconnect" write={disconnectAccount(account.id)} close={close} />
      )}
    </div>
  )
}
