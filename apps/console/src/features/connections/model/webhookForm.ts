/**
 * The webhook dialog's values: a new endpoint, or a new signing key for one.
 * @stability unstable
 * @since 0.0.1
 */
import { CommaList } from "@envoyos/protocol/CommaList"
import { RedactedSigningKey, SigningKey, WebhookRegistration } from "@envoyos/protocol/Webhooks"
import { Option, Redacted, Schema, SchemaGetter } from "effect"
import { Base64 } from "effect/encoding"

const readKey = Schema.decodeUnknownOption(SigningKey)

const key = Schema.String.check(
  Schema.makeFilter((text) =>
    Option.isSome(readKey(text.trim())) || "Enter a key that starts with whsec_, or create one."
  )
)

/**
 * A new random signing key, for a webhook whose other side has none yet.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const newSigningKey = () => "whsec_" + Base64.encode(crypto.getRandomValues(new Uint8Array(32)))

const eventName = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/

/**
 * What the dialog's inputs hold. `scope` is the account of an incoming relay or the app of an outgoing
 * subscription. `events` is a comma-separated list.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WebhookFormValues = Schema.Struct({
  label: Schema.String,
  direction: Schema.Literals(["incoming", "outgoing"]),
  scope: Schema.String,
  destination: Schema.String,
  events: Schema.String,
  key: Schema.String
})

/**
 * The decoded type of `WebhookFormValues`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type WebhookFormValues = typeof WebhookFormValues.Type

/**
 * Values to the registration payload. Each issue sits on the field it names.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WebhookForm = Schema.Struct({
  label: Schema.String.check(
    Schema.makeFilter((text) => /^[^\r\n]{1,80}$/.test(text.trim()) || "Enter a name of up to 80 characters.")
  ),
  direction: WebhookFormValues.fields.direction,
  scope: Schema.String.check(Schema.makeFilter((text) => text !== "" || "Choose one.")),
  destination: Schema.String,
  events: Schema.String.check(Schema.makeFilter((text) => {
    const names = Schema.decodeSync(CommaList)(text)

    return names.length > 0 && names.length <= 100 && names.every((name) => eventName.test(name)) ||
      "Separate event names with commas, such as push, issues."
  })),
  key
}).check(
  Schema.makeFilter((values) =>
    values.direction === "incoming" || URL.parse(values.destination.trim())?.protocol === "https:" ||
    { path: ["destination"], issue: "Enter an address starting with https://." }
  )
).pipe(
  Schema.decodeTo(WebhookRegistration, {
    decode: SchemaGetter.transform((values) => {
      const common = {
        label: values.label.trim(),
        events: Schema.decodeSync(CommaList)(values.events),
        key: Redacted.make(values.key.trim())
      }

      return values.direction === "incoming"
        ? { ...common, direction: "incoming" as const, connection: values.scope }
        : { ...common, direction: "outgoing" as const, app: values.scope, destination: values.destination.trim() }
    }),
    encode: SchemaGetter.transform((registration) => ({
      label: registration.label,
      direction: registration.direction,
      scope: registration.direction === "incoming" ? registration.connection : registration.app,
      destination: registration.direction === "outgoing" ? registration.destination : "",
      events: registration.events.join(", "),
      key: Redacted.value(registration.key)
    }))
  })
)

/**
 * The rotate dialog's one value, decoded to the new signing key.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SigningKeyForm = Schema.Struct({ key }).pipe(
  Schema.decodeTo(Schema.Struct({ key: RedactedSigningKey }), {
    decode: SchemaGetter.transform(({ key }) => ({ key: Redacted.make(key.trim()) })),
    encode: SchemaGetter.transform(({ key }) => ({ key: Redacted.value(key) }))
  })
)
