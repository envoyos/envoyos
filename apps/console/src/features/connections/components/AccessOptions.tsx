/**
 * The rarely needed half of app access: single operations, limits, and the names a static app picks for itself.
 * @stability unstable
 * @since 0.0.1
 */
import type { BindingPolicy } from "@envoyos/protocol/Integrations"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import type { ReactNode } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { type AccessAsk, targetName } from "../model/access.ts"
import type { BindingFormValues } from "../model/bindingForm.ts"
import type { ToolOperation } from "../model/toolOperation.ts"
import { ActionList } from "./ActionList.tsx"
import { BindingLimits, type LimitField } from "./BindingLimits.tsx"

/**
 * Renders one field of the access form.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccessField = <Name extends keyof BindingFormValues>(
  name: Name,
  render: (field: LimitField<BindingFormValues[Name]>) => ReactNode
) => ReactNode

// Operations that write to someone's mailbox, which the owner may limit to named recipients.
const mailing = new Set(["google.gmail.messages.send", "google.gmail.drafts.create", "resend.emails.send"])

/**
 * More options of the access dialog. The line shows how many limits are set, so a closed section never hides one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessOptions({ ask, allowed, operations, policy, values, locked, changeKind, field }: {
  ask: AccessAsk
  allowed: ReadonlyArray<string> | undefined
  operations: ReadonlyArray<ToolOperation>
  policy: typeof BindingPolicy.Type | undefined
  values: BindingFormValues
  /** An existing grant or an app's request keeps its name and type. */
  locked: boolean
  changeKind: (kind: string) => void
  field: AccessField
}) {
  const names = [...ask.required, ...ask.optional.filter((name) => !allowed || allowed.includes(name))]
  const limits = [
    values.daily !== null,
    values.expiresAt !== "",
    values.inputFields !== "",
    values.outputFields !== "",
    values.destinations !== ""
  ].filter(Boolean).length
  const provider = operations.find((item) => names.includes(item.name))?.provider
  const kinds = [...new Set(operations.filter((item) => item.provider === provider).map((item) => item.target))]

  return (
    <Disclosure
      label="More options"
      trailing={limits ? limits + (limits === 1 ? " limit" : " limits") : undefined}
    >
      {!ask.fixed && !locked && (
        <div className="grid gap-3 sm:grid-cols-2">
          {field("slot", (slot) => (
            <Field invalid={!!slot.error} className="min-w-0">
              <FieldLabel>Name in the app</FieldLabel>
              <Input
                value={slot.value}
                onBlur={slot.blur}
                onChange={(event) => slot.change(event.currentTarget.value)}
              />
              {slot.error && <FieldError role="alert">{slot.error}</FieldError>}
            </Field>
          ))}
          <Choice
            label="Reaches"
            options={kinds.map((id) => ({ id, name: targetName(id) }))}
            value={ask.kind}
            change={changeKind}
          />
        </div>
      )}
      {field("operations", (granted) => (
        <ActionList
          operations={operations}
          names={names}
          required={ask.required}
          value={granted.value}
          change={granted.change}
        />
      ))}
      {field("daily", (daily) =>
        field("expiresAt", (expiry) => (
          <BindingLimits
            policy={policy}
            destinations={values.operations.some((name) => mailing.has(name))}
            daily={daily}
            field={field}
            onExpiry={expiry.change}
            expiryError={expiry.error}
          />
        )))}
    </Disclosure>
  )
}
