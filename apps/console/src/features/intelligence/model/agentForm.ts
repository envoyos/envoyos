/**
 * The agent dialog's values and the rules that turn them into an agent revision.
 * @stability unstable
 * @since 0.0.1
 */
import { Configure, Definition, Grant } from "@envoyos/protocol/Agents"
import type { AgentId } from "@envoyos/sdk/Identifiers"
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"
import { Schema, SchemaGetter } from "effect"

import { isMoney, microdollars } from "./spend.ts"

// Validation messages are built once, before any provider is mounted, so they use the default settings.
const format = makeFormat(defaultFormatSettings)

// The server names an agent without spaces, and Console shows hyphens as spaces.
const agentName = (text: string) => text.trim().replace(/\s+/g, "-")

const whole = (label: string, minimum: number, maximum: number) =>
  Schema.String.check(
    Schema.makeFilter((text) =>
      /^[0-9]+$/.test(text.trim()) && Number(text) >= minimum && Number(text) <= maximum ||
      "Enter " + label + " from " + format.number(minimum) + " to " + format.number(maximum) + "."
    )
  )

/**
 * What the dialog's inputs hold. Limits stay text until they decode.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentFormValues = Schema.Struct({
  name: Schema.String.check(
    Schema.makeFilter((text) =>
      /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(agentName(text)) ||
      (text.trim() ? "Use only letters, numbers, spaces and hyphens." : "Give it a name.")
    )
  ),
  instructions: Schema.String.check(
    Schema.makeFilter((text) => text.trim() !== "" || "Say what it should do.")
  ),
  profile: Schema.String.check(Schema.makeFilter((text) => text !== "" || "Choose a model.")),
  // The picker's value arrives as a string. Decoding checks it is a privacy level.
  privacy: Schema.String.check(Schema.makeFilter((text) => text !== "" || "Choose what it may see.")).pipe(
    Schema.decodeTo(Definition.fields.privacy, {
      decode: SchemaGetter.passthrough({ strict: false }),
      encode: SchemaGetter.passthrough({ strict: false })
    })
  ),
  setup: Schema.Array(Schema.String),
  grants: Schema.Array(Schema.toEncoded(Grant)).check(
    Schema.makeFilter((grants) => grants.length <= 32 || "Choose up to 32.")
  ),
  spend: Schema.String.check(
    Schema.makeFilter((text) =>
      isMoney(text) && microdollars(text) <= 1_000_000_000 ||
      "Enter an amount up to $1,000."
    )
  ),
  turns: whole("turns", 1, 64),
  calls: whole("tool calls", 1, 32),
  tokens: whole("tokens per turn", 1, 65536),
  seconds: Schema.String.check(
    Schema.makeFilter((text) =>
      /^[0-9]+(?:\.[0-9]{1,3})?$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 86400 ||
      "Enter 1 to 86,400 seconds."
    )
  )
})

/**
 * What the form cannot choose: the app, the revision it replaces, and the saved definition whose other settings
 * carry over.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AgentFormContext {
  readonly app: string
  readonly previous: { readonly id: AgentId; readonly revision: number } | undefined
  readonly initial: typeof Definition.Type | undefined
}

/**
 * Decode the dialog's values to the `configure` request the API takes. An agent with memory needs private input.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { agentForm } from "./features/intelligence/model/agentForm.ts"
 *
 * const request = Schema.decodeUnknownSync(agentForm({ app: "tide", previous: undefined, initial: undefined }))({
 *   name: "inbox-digest",
 *   instructions: "Summarize unread mail",
 *   profile: "drafting",
 *   privacy: "internal",
 *   setup: [],
 *   grants: [],
 *   spend: "0.05",
 *   turns: "5",
 *   calls: "4",
 *   tokens: "1024",
 *   seconds: "120"
 * })
 * request.definition.maxTools // 0
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const agentForm = ({ app, previous, initial }: AgentFormContext) =>
  AgentFormValues.check(
    Schema.makeFilter((values) =>
      !initial?.memory || values.privacy === "private" ||
      { path: ["privacy"], issue: "This agent remembers past runs, so it needs private data." }
    )
  ).pipe(
    Schema.decodeTo(Configure, {
      decode: SchemaGetter.transform((values) => ({
        app,
        ...previous && { previous },
        definition: {
          skills: [],
          retention: 86400000,
          ...initial,
          name: agentName(values.name),
          instructions: values.instructions,
          profile: values.profile,
          privacy: values.privacy,
          setup: values.setup,
          grants: values.grants,
          maxCost: microdollars(values.spend),
          maxTokens: Number(values.tokens),
          maxTurns: Number(values.turns),
          // A run without tools makes no tool calls. An unchanged tool-less agent keeps its saved limit.
          maxTools: values.grants.length || values.setup.length
            ? Number(values.calls)
            : initial && !initial.grants.length
            ? initial.maxTools
            : 0,
          timeout: Math.round(Number(values.seconds) * 1000)
        }
      })),
      encode: SchemaGetter.transform((request) => ({
        name: request.definition.name,
        instructions: request.definition.instructions,
        profile: request.definition.profile,
        privacy: request.definition.privacy,
        setup: request.definition.setup ?? [],
        grants: request.definition.grants,
        spend: String(request.definition.maxCost / 1_000_000),
        turns: String(request.definition.maxTurns),
        calls: String(request.definition.maxTools || 4),
        tokens: String(request.definition.maxTokens),
        seconds: String(request.definition.timeout / 1000)
      }))
    })
  )
