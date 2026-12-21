/**
 * The OpenAPI import's account values and the import they send.
 * @stability unstable
 * @since 0.0.1
 */
import { importApi } from "@envoyos/protocol/OpenApi"
import { Redacted, Schema, SchemaGetter } from "effect"

/**
 * What the review step's inputs hold. `secret` is empty when the operations need no key or sign in with OAuth.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OpenApiImportValues = Schema.Struct({
  label: Schema.String,
  namespace: Schema.String,
  secret: Schema.String
})

/**
 * The decoded type of `OpenApiImportValues`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OpenApiImportValues = typeof OpenApiImportValues.Type

/**
 * The reviewed document and the operations chosen from it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OpenApiSelection {
  readonly document: Schema.JsonObject
  readonly server: string
  readonly selected: ReadonlyArray<string>
}

/**
 * Values to the `importApi` payload for `selection`. `keyed` requires a key, for operations that use an API key or a
 * bearer token. Each issue sits on the field it names.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const openApiImportForm = (selection: OpenApiSelection, keyed: boolean) =>
  Schema.Struct({
    label: Schema.String.check(
      Schema.makeFilter((text) =>
        text.trim() !== "" && text.trim().length <= 128 || "Enter an account name of up to 128 characters."
      )
    ),
    namespace: Schema.String.check(Schema.makeFilter((text) =>
      /^[a-z][a-z0-9-]{0,39}$/.test(text.trim()) ||
      "Start with a lowercase letter. Use up to 40 lowercase letters, digits and hyphens."
    )),
    secret: Schema.String.check(
      Schema.makeFilter((text) =>
        (keyed ? /^[\x21-\x7e]{1,2048}$/ : /^(?:[\x21-\x7e]{1,2048})?$/).test(text.trim()) ||
        "Paste the key without spaces."
      )
    )
  }).pipe(
    Schema.decodeTo(importApi, {
      decode: SchemaGetter.transform((values) => ({
        document: selection.document,
        server: selection.server,
        selected: selection.selected,
        label: values.label.trim(),
        namespace: values.namespace.trim(),
        ...values.secret.trim() !== "" && { key: Redacted.make(values.secret.trim()) }
      })),
      encode: SchemaGetter.transform((payload) => ({ label: payload.label, namespace: payload.namespace, secret: "" }))
    })
  )
