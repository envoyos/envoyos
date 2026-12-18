/**
 * Signed, read-only MCP content. No access to application storage is implicit.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const item = {
  name: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/), Schema.isMaxLength(48)),
  description: Schema.NonEmptyString.check(Schema.isPattern(/\S/), Schema.isMaxLength(512))
}
const text = Schema.NonEmptyString.check(Schema.isMaxLength(32768))
const prompt = Schema.Struct({
  ...item,
  template: text,
  arguments: Schema.Array(Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]{0,31}$/))).check(Schema.isMaxLength(16))
}).check(Schema.makeFilter((p) => {
  const slots = [...p.template.matchAll(/\{\{([a-z][a-z0-9_]*)\}\}/g)]
  if (slots.length > 16 || /[{}]{2}/.test(p.template.replace(/\{\{[a-z][a-z0-9_]*\}\}/g, ""))) {
    return "Use at most 16 valid prompt placeholders"
  }
  const names = new Set(slots.map((m) => m[1]))
  return names.size === p.arguments.length && new Set(p.arguments).size === names.size &&
      p.arguments.every((key) => names.has(key) && key !== "constructor") ||
    "Declare each prompt argument once and use it in the template"
}))
const skill = Schema.Struct({
  ...item,
  instructions: text,
  files: Schema.optionalKey(
    Schema.Array(Schema.Struct({
      path: Schema.String.check(Schema.isPattern(/^(?:references|assets)\/[a-zA-Z0-9_-]{1,64}\.(?:md|txt|json)$/)),
      text
    })).check(
      Schema.isMaxLength(16),
      Schema.makeFilter((files) => new Set(files.map((f) => f.path)).size === files.length)
    )
  )
})

/**
 * App-defined MCP items are granted separately by kind and name.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Mcp = Schema.Struct({
  resources: Schema.optionalKey(
    Schema.Array(Schema.Struct({ ...item, text, mimeType: Schema.Literals(["text/plain", "text/markdown"]) })).check(
      Schema.isMaxLength(64)
    )
  ),
  prompts: Schema.optionalKey(Schema.Array(prompt).check(Schema.isMaxLength(64))),
  skills: Schema.optionalKey(Schema.Array(skill).check(Schema.isMaxLength(64)))
}).check(
  Schema.makeFilter((content) =>
    new TextEncoder().encode(JSON.stringify(content)).length <= 262144 || "MCP content exceeds 256 KiB"
  )
)
