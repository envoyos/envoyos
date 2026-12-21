/**
 * The provider dialog's values and the rules that turn them into a connection change.
 * @stability unstable
 * @since 0.0.1
 */
import { newConnection, secret } from "@envoyos/protocol/ai/Connections"
import { providers } from "@envoyos/protocol/ai/Profiles"
import { Redacted, Schema, SchemaGetter } from "effect"

const name = Schema.String.check(
  Schema.makeFilter((text) => text.trim() !== "" || "Enter a connection name."),
  Schema.makeFilter((text) => text.trim().length <= 80 || "Use 80 characters or fewer.")
)

// The picker's value arrives as a string. Decoding checks it is a supported provider.
const provider = Schema.String.pipe(Schema.decodeTo(providers, {
  decode: SchemaGetter.passthrough({ strict: false }),
  encode: SchemaGetter.passthrough({ strict: false })
}))

const key = Schema.String.check(
  Schema.makeFilter((text) => text.trim() !== "" || "Paste an API key."),
  Schema.makeFilter((text) => text.trim().length <= 4096 || "This key is too long.")
)

/**
 * What the dialog's inputs hold. The key is plain text only until it is decoded into a `Redacted` value.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ProviderFormValues = Schema.Struct({ provider, name, key })

/**
 * Decode a new connection: a provider, a unique display name and its API key.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { addProviderForm } from "./features/intelligence/model/providerForm.ts"
 *
 * Schema.decodeSync(addProviderForm)({ provider: "openai", name: " Research ", key: "sk-1" }).name // "Research"
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const addProviderForm = ProviderFormValues.pipe(
  Schema.decodeTo(newConnection, {
    decode: SchemaGetter.transform((values) => ({
      provider: values.provider,
      name: values.name.trim(),
      key: Redacted.make(values.key.trim())
    })),
    encode: SchemaGetter.transform((connection) => ({
      provider: connection.provider,
      name: connection.name,
      key: ""
    }))
  })
)

/**
 * Decode a key rotation. The name stays as it is, so only the key is checked.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const rotateProviderForm = Schema.Struct({ provider, key }).pipe(
  Schema.decodeTo(secret, {
    decode: SchemaGetter.transform((values) => ({ provider: values.provider, key: Redacted.make(values.key.trim()) })),
    encode: SchemaGetter.transform((change) => ({ provider: change.provider, key: "" }))
  })
)
