/**
 * Flat forms of the domain's tagged unions for the agent's tool parameters. A tool's JSON Schema shows every member of
 * a union in full, and the draft and memory-data unions repeat across tools; a flat object with every field optional
 * costs a fraction of that, and decodes into the union, which checks each kind's fields.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import { MemoryData } from "../memory/Memory.ts"
import { Draft } from "../suggestions/Draft.ts"
import { SuggestionKind } from "../suggestions/Kinds.ts"

const Media = Schema.optionalKey(Schema.Array(Schema.String))

/**
 * An id schema without its identifier, so a tool's JSON Schema writes it inline instead of as a `$ref` and a
 * definition beside it.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const inline = <S extends Schema.Top>(id: S): S["Rebuild"] => id.annotate({ identifier: undefined })

/**
 * A draft as the agent sends it: `kind`, and the fields that kind takes (`tide://guide/kinds`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DraftParameter = Schema.Struct({
  kind: SuggestionKind,
  text: Schema.optionalKey(Schema.String),
  angle: Schema.optionalKey(Schema.String),
  media: Media,
  parts: Schema.optionalKey(Schema.Array(Schema.Struct({
    heading: Schema.optionalKey(Schema.String),
    text: Schema.String,
    media: Media
  }))),
  title: Schema.optionalKey(Schema.String),
  hook: Schema.optionalKey(Schema.String),
  beats: Schema.optionalKey(Schema.Array(Schema.String)),
  length: Schema.optionalKey(Schema.String),
  brief: Schema.optionalKey(Schema.String),
  caption: Schema.optionalKey(Schema.String)
}).pipe(Schema.decodeTo(Draft, SchemaTransformation.passthrough({ strict: false })))

/**
 * Memory data as the agent sends it: `_tag` (the field it is for), and that field's values.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryDataParameter = Schema.Struct({
  _tag: Schema.Literals(["pillars", "avoid", "goal", "cadence", "circle", "reply"]),
  values: Schema.optionalKey(Schema.Array(Schema.String)),
  followers: Schema.optionalKey(Schema.Finite),
  by: Schema.optionalKey(Schema.String),
  posts: Schema.optionalKey(Schema.Finite),
  replies: Schema.optionalKey(Schema.Finite),
  threads: Schema.optionalKey(Schema.Finite),
  long: Schema.optionalKey(Schema.Finite),
  name: Schema.optionalKey(Schema.String),
  rule: Schema.optionalKey(Schema.Literals(["never", "careful", "always"]))
}).pipe(Schema.decodeTo(MemoryData, SchemaTransformation.passthrough({ strict: false })))
