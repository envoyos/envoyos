/**
 * The provider dialog's values and the rules that turn them into a connection change.
 * @stability unstable
 * @since 0.0.1
 */
import { NewConnection, Secret } from "@envoyos/protocol/ai/Connections"
import { Provider } from "@envoyos/protocol/ai/Profiles"
import { Redacted, Schema, SchemaGetter } from "effect"

import { providerLabel } from "../../../lib/providers.ts"

const name = Schema.String.check(
  Schema.makeFilter((text) => text.trim().length <= 80 || "Use 80 characters or fewer.")
)

// The picker's value arrives as a string. Decoding checks it is a supported provider.
const provider = Schema.String.pipe(Schema.decodeTo(Provider, {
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
 * Decode a new provider and its API key. `taken` lists the names in use: without a name of its own, the key gets its
 * provider's, numbered when that is taken.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { addProviderForm } from "./features/intelligence/model/providerForm.ts"
 *
 * const form = addProviderForm(["OpenAI"])
 * Schema.decodeSync(form)({ provider: "openai", name: "", key: "sk-1" }).name // "OpenAI 2"
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const addProviderForm = (taken: ReadonlyArray<string>) =>
  ProviderFormValues.pipe(
    Schema.decodeTo(NewConnection, {
      decode: SchemaGetter.transform((values) => ({
        provider: values.provider,
        name: values.name.trim() || freeName(providerLabel("model", values.provider), taken),
        key: Redacted.make(values.key.trim())
      })),
      encode: SchemaGetter.transform((connection) => ({
        provider: connection.provider,
        name: connection.name,
        key: ""
      }))
    })
  )

function freeName(base: string, taken: ReadonlyArray<string>) {
  let name = base
  for (let next = 2; taken.includes(name); next++) name = base + " " + next

  return name
}

/**
 * Decode a key rotation. The name stays as it is, so only the key is checked.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const rotateProviderForm = Schema.Struct({ provider, key }).pipe(
  Schema.decodeTo(Secret, {
    decode: SchemaGetter.transform((values) => ({ provider: values.provider, key: Redacted.make(values.key.trim()) })),
    encode: SchemaGetter.transform((change) => ({ provider: change.provider, key: "" }))
  })
)
