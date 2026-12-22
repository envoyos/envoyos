/**
 * The app access dialog's values and the grant they decode to.
 * @stability unstable
 * @since 0.0.1
 */
import { CommaList } from "@envoyos/protocol/CommaList"
import { bind, type environment } from "@envoyos/protocol/Integrations"
import { Schema, SchemaGetter } from "effect"

const name = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}$/

const slot = Schema.String.check(Schema.makeFilter((text) =>
  name.test(text.trim()) ||
  "Use letters, digits, dots, dashes or underscores, starting with a letter or digit."
))

const daily = Schema.String.check(
  Schema.makeFilter((text) =>
    text.trim() === "" || /^[0-9]+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 2147483647 ||
    "Enter a whole number of calls, or leave it empty for no limit."
  )
)

// A blank list allows every field. A dash blocks every field.
const fields = Schema.String.check(Schema.makeFilter((text) => {
  if (text.trim() === "" || text.trim() === "-") return true

  const names = Schema.decodeSync(CommaList)(text)

  return names.length > 0 && names.every((field) => name.test(field)) ||
    "Separate field names with commas, or enter a dash to block all."
}))

const mailbox = /^[a-zA-Z0-9._+%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,63}$/

const destinations = Schema.String.check(Schema.makeFilter((text) => {
  if (text.trim() === "") return true

  const addresses = Schema.decodeSync(CommaList)(text)
  if (!addresses.length) return "Enter at least one recipient email, or leave it empty to allow all."

  return addresses.every((address) => mailbox.test(address)) || "Separate recipient emails with commas."
}))

const expiresAt = (now: number) =>
  Schema.String.check(Schema.makeFilter((text) => {
    if (text === "") return true
    if (!/^[0-9]+$/.test(text)) return "Choose a valid expiration date and local time."

    return Number(text) > now || "Choose a future expiration."
  }))

/**
 * What the dialog's inputs hold. `expiresAt` is Unix milliseconds as text, empty for no expiry, or `invalid` when the
 * date and time pickers do not name a local time.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BindingFormValues = Schema.Struct({
  slot: Schema.String,
  daily: Schema.String,
  inputFields: Schema.String,
  outputFields: Schema.String,
  destinations: Schema.String,
  expiresAt: Schema.String
})

/**
 * The decoded type of `BindingFormValues`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BindingFormValues = typeof BindingFormValues.Type

/**
 * The choices made outside the text fields: the app, account, target and operations, and the grant this replaces.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BindingSelection {
  readonly app: string
  readonly environment: typeof environment.Type
  readonly connection: string
  readonly kind: string
  readonly target: string
  readonly operations: ReadonlyArray<string>
  readonly setup?: string | undefined
  readonly revision?: number | undefined
}

/**
 * The dialog's text fields, checked as the owner types. The app, account, target and operations are chosen outside
 * them, so their checks wait for `bindingForm` on submit and never block a field that shows no error.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const bindingFields = (now: number) =>
  Schema.Struct({
    slot,
    daily,
    inputFields: fields,
    outputFields: fields,
    destinations,
    expiresAt: expiresAt(now)
  })

const list = (text: string) => text.trim() === "-" ? [] : Schema.decodeSync(CommaList)(text)

/**
 * Values to the `bind` payload for `selection`. Each issue sits on the field it names. `now` bounds the expiry.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { bindingForm } from "./features/connections/model/bindingForm.ts"
 *
 * const form = bindingForm(selection, Date.now())
 * Schema.decodeSync(form)({ ...values, destinations: "owner@example.com, " }).policy // { destinations: ["owner@example.com"] }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const bindingForm = (selection: BindingSelection, now: number) =>
  bindingFields(now).pipe(
    Schema.decodeTo(bind, {
      decode: SchemaGetter.transform((values) => {
        const policy = {
          ...values.inputFields.trim() !== "" && { inputFields: list(values.inputFields) },
          ...values.outputFields.trim() !== "" && { outputFields: list(values.outputFields) },
          ...values.destinations.trim() !== "" && { destinations: Schema.decodeSync(CommaList)(values.destinations) },
          ...values.daily.trim() !== "" && { dailyCalls: Number(values.daily) },
          ...values.expiresAt !== "" && { expiresAt: Number(values.expiresAt) }
        }

        return {
          app: selection.app,
          environment: selection.environment,
          slot: values.slot.trim(),
          connection: selection.connection,
          kind: selection.kind,
          target: selection.target,
          operations: selection.operations,
          ...selection.setup && { setup: selection.setup },
          ...selection.revision !== undefined && { revision: selection.revision },
          ...Object.keys(policy).length > 0 && { policy }
        }
      }),
      encode: SchemaGetter.transform((grant) => ({
        slot: grant.slot,
        daily: grant.policy?.dailyCalls === undefined ? "" : String(grant.policy.dailyCalls),
        inputFields: listText(grant.policy?.inputFields),
        outputFields: listText(grant.policy?.outputFields),
        destinations: listText(grant.policy?.destinations),
        expiresAt: grant.policy?.expiresAt === undefined ? "" : String(grant.policy.expiresAt)
      }))
    })
  )

/**
 * A saved field or recipient list as the text field shows it: empty for none set, a dash for an empty list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function listText(names: ReadonlyArray<string> | undefined): string {
  if (names === undefined) return ""

  return names.length ? names.join(", ") : "-"
}
