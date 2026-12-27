/**
 * The app access dialog's values and the grant they decode to.
 * @stability unstable
 * @since 0.0.1
 */
import { CommaList } from "@envoyos/protocol/CommaList"
import { Bind, type Environment } from "@envoyos/protocol/Integrations"
import { Schema, SchemaGetter } from "effect"

const name = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}$/

const slot = Schema.String.check(Schema.makeFilter((text) =>
  name.test(text.trim()) ||
  "Use letters, digits, dots, dashes or underscores, starting with a letter or digit."
))

const daily = Schema.NullOr(
  Schema.Number.check(
    Schema.makeFilter((calls) =>
      Number.isInteger(calls) && calls >= 1 && calls <= 2147483647 || "Enter a whole number of 1 or more."
    )
  )
)

const chosen = (missing: string) => Schema.String.check(Schema.makeFilter((text) => text !== "" || missing))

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
 * What the dialog's inputs hold. `daily` is `null` for no limit. `expiresAt` is Unix milliseconds as text, empty for no
 * expiry, or `invalid` when the date and time pickers do not name a local time.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BindingFormValues = Schema.Struct({
  connection: Schema.String,
  app: Schema.String,
  slot: Schema.String,
  kind: Schema.String,
  target: Schema.String,
  operations: Schema.Array(Schema.String),
  daily: Schema.NullOr(Schema.Number),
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
 * What the grant carries besides the form: the deployment's environment, the app's setup request and the revision of
 * the grant this replaces.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface GrantContext {
  readonly environment: typeof Environment.Type
  readonly setup?: string | undefined
  readonly revision?: number | undefined
}

/**
 * The dialog's fields, checked as the owner edits them. `now` bounds the expiry.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const bindingFields = (now: number) =>
  Schema.Struct({
    connection: chosen("Choose an account."),
    app: chosen("Choose an app."),
    slot,
    kind: Schema.String,
    target: chosen("Choose what the app can reach."),
    operations: Schema.Array(Schema.String).check(
      Schema.makeFilter((names) => names.length > 0 || "Allow at least one thing.")
    ),
    daily,
    inputFields: fields,
    outputFields: fields,
    destinations,
    expiresAt: expiresAt(now)
  })

const list = (text: string) => text.trim() === "-" ? [] : Schema.decodeSync(CommaList)(text)

/**
 * Values to the `bind` payload. Each issue sits on the field it names. `now` bounds the expiry.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { bindingForm } from "./features/connections/model/bindingForm.ts"
 *
 * const form = bindingForm({ environment: "production" }, Date.now())
 * Schema.decodeSync(form)({ ...values, destinations: "owner@example.com, " }).policy // { destinations: ["owner@example.com"] }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const bindingForm = (context: GrantContext, now: number) =>
  bindingFields(now).pipe(
    Schema.decodeTo(Bind, {
      decode: SchemaGetter.transform((values) => {
        const policy = {
          ...values.inputFields.trim() !== "" && { inputFields: list(values.inputFields) },
          ...values.outputFields.trim() !== "" && { outputFields: list(values.outputFields) },
          ...values.destinations.trim() !== "" && { destinations: Schema.decodeSync(CommaList)(values.destinations) },
          ...values.daily !== null && { dailyCalls: values.daily },
          ...values.expiresAt !== "" && { expiresAt: Number(values.expiresAt) }
        }

        return {
          app: values.app,
          environment: context.environment,
          slot: values.slot.trim(),
          connection: values.connection,
          kind: values.kind,
          target: values.target,
          operations: values.operations,
          ...context.setup && { setup: context.setup },
          ...context.revision !== undefined && { revision: context.revision },
          ...Object.keys(policy).length > 0 && { policy }
        }
      }),
      encode: SchemaGetter.transform((grant) => ({
        connection: grant.connection,
        app: grant.app,
        slot: grant.slot,
        kind: grant.kind,
        target: grant.target,
        operations: grant.operations,
        daily: grant.policy?.dailyCalls ?? null,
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
