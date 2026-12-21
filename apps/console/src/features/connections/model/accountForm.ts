/**
 * The connect-account dialog's values and the payload each sign-in method sends.
 * @stability unstable
 * @since 0.0.1
 */
import { authorize, posthog, tokenConnection, type tokenProvider } from "@envoyos/protocol/Integrations"
import { Redacted, Schema, SchemaGetter } from "effect"

const label = Schema.String.check(
  Schema.makeFilter((text) =>
    text.trim() !== "" && text.trim().length <= 128 || "Enter an account name of up to 128 characters."
  )
)

const secret = Schema.String.check(
  Schema.makeFilter((text) => /^\S{1,2048}$/.test(text.trim()) || "Paste the API key without spaces.")
)

/**
 * What the dialog's inputs hold. `operations` lists the Google operations the owner ticked. Fields a method does
 * not use stay empty.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountFormValues = Schema.Struct({
  label: Schema.String,
  secret: Schema.String,
  origin: Schema.String,
  operations: Schema.Array(Schema.String)
})

/**
 * The decoded type of `AccountFormValues`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccountFormValues = typeof AccountFormValues.Type

const empty: AccountFormValues = { label: "", secret: "", origin: "", operations: [] }

/**
 * Values to the API key payload for a token provider. `reconnect` rotates the key of an existing account.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const tokenAccountForm = (provider: typeof tokenProvider.Type, reconnect?: string) =>
  Schema.Struct({ ...AccountFormValues.fields, label, secret }).pipe(
    Schema.decodeTo(tokenConnection, {
      decode: SchemaGetter.transform((values) => ({
        provider,
        label: values.label.trim(),
        key: Redacted.make(values.secret.trim()),
        ...reconnect && { reconnect }
      })),
      encode: SchemaGetter.transform((payload) => ({ ...empty, label: payload.label }))
    })
  )

/**
 * Values to the PostHog payload: an API key for a regional or private origin.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const posthogForm = (reconnect?: string) =>
  Schema.Struct({
    ...AccountFormValues.fields,
    label,
    secret,
    origin: Schema.String.check(
      Schema.makeFilter((text) =>
        URL.parse(text.trim())?.protocol === "https:" || "Enter the PostHog address, starting with https://."
      )
    )
  }).pipe(
    Schema.decodeTo(posthog, {
      decode: SchemaGetter.transform((values) => ({
        label: values.label.trim(),
        origin: values.origin.trim(),
        key: Redacted.make(values.secret.trim()),
        ...reconnect && { reconnect }
      })),
      encode: SchemaGetter.transform((payload) => ({ ...empty, label: payload.label, origin: payload.origin }))
    })
  )

/**
 * Values to the OAuth consent payload. `required` operations are always requested, whatever was ticked.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const oauthAccountForm = (
  provider: typeof authorize.Type["provider"],
  options: { readonly reconnect?: string | undefined; readonly required?: ReadonlyArray<string> | undefined }
) =>
  Schema.Struct({
    ...AccountFormValues.fields,
    label,
    operations: Schema.Array(Schema.String).check(
      Schema.makeFilter((operations) =>
        provider !== "google" || operations.length + (options.required?.length ?? 0) > 0 ||
        "Select at least one Google operation."
      )
    )
  }).pipe(
    Schema.decodeTo(authorize, {
      decode: SchemaGetter.transform((values) => ({
        ...provider && { provider },
        label: values.label.trim(),
        operations: provider === "google" ? [...new Set([...options.required ?? [], ...values.operations])] : [],
        ...options.reconnect && { reconnect: options.reconnect }
      })),
      encode: SchemaGetter.transform((payload) => ({ ...empty, label: payload.label, operations: payload.operations }))
    })
  )
