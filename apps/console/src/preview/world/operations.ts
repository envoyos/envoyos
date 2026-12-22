/**
 * The built-in operation catalogue, decoded from the snapshot that `scripts/fixtures/PreviewOperations.ts` writes.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import snapshot from "./operations.snap?raw"

const catalog = Schema.fromJsonString(Schema.Struct({
  host: Schema.String,
  name: Schema.String,
  description: Schema.String,
  target: Schema.String,
  risk: Schema.String,
  provider: Schema.String,
  approval: Schema.Boolean,
  scopes: Schema.Array(Schema.String),
  paged: Schema.Boolean,
  input: Schema.Struct({
    dialect: Schema.Literal("draft-2020-12"),
    schema: Schema.JsonObject,
    definitions: Schema.Record(Schema.String, Schema.JsonObject)
  }),
  output: Schema.JsonObject
}))

// The snapshot is generated and checked in. Decoding fails at load only when the generator and this schema disagree.
const definitions = snapshot.trim().split("\n").map((line) => Schema.decodeUnknownSync(catalog)(line))

/**
 * Every built-in operation without its schemas and host, as the tool catalogue lists them.
 * @internal
 */
export const operations = definitions.map(({ input: _input, output: _output, host: _host, ...item }) => item)

/**
 * One built-in operation with its input and output schemas, or `undefined` for an unknown name.
 * @internal
 */
export const builtIn = (name: string) => definitions.find((item) => item.name === name)
