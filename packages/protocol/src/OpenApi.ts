/**
 * OpenAPI import and stored route contracts.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Only the owner chooses the server and endpoints. The key never enters the document.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const importApi = Schema.Struct({
  document: Schema.JsonObject.annotate({
    description: "Open by design: an OpenAPI document, checked by the importer."
  }),
  label: Schema.NonEmptyString.check(Schema.isMaxLength(128)),
  namespace: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,39}$/)),
  server: Schema.NonEmptyString.check(Schema.isMaxLength(1024)),
  selected: Schema.Array(Schema.NonEmptyString).check(Schema.isMinLength(1), Schema.isMaxLength(250)),
  key: Schema.optionalKey(Schema.Redacted(Schema.String.check(Schema.isPattern(/^[\x21-\x7e]{1,2048}$/))))
})

/**
 * A resolved operation has one pinned destination and no caller-controlled headers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Route {
  id: string
  description: string
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  path: string
  auth: string
  oauth?: {
    scheme: string
    issuer?: string
    authorization?: string
    token?: string
    required: Array<string>
    scopes?: Array<string>
  }
  query: Array<string>
  params: Array<string>
  properties: Record<string, Schema.JsonObject>
  required: Array<string>
}
